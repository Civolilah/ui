/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import i18next, { t } from 'i18next';
import { atom, getDefaultStore } from 'jotai';
import { sha256 } from 'js-sha256';
import { isEqual, omit } from 'lodash';
import { currentToken } from '$app/common/helpers/company-session';
import { toast } from '$app/common/helpers/toast/toast';
import { $refetch, RefetchKey } from '$app/common/hooks/useRefetch';
import {
  AiAnswer,
  AiChange,
  AiChangeStatus,
  AiEntry,
  AiNotice,
  AiToolCall,
  AiWriteOutcome,
} from '$app/common/interfaces/ai';
import { Invoice } from '$app/common/interfaces/invoice';
import {
  AiError,
  callTool,
  deleteConversation,
  giveConsent,
  logWrite,
  settleWrite,
  withdrawConsent,
} from '$app/common/queries/ai';
import { updateAssistant } from '$app/common/stores/slices/company-users';
import { store } from '$app/common/stores/store';
import { AiPrepared, AiSettled, notDone } from './changes/change';
import { companyUser, currencyOf, loadStatics, now, timeZone } from './context';
import { AiRecord, inParallel, readRecord } from './records';
import { isChange, parseField, prepareChange, runTool } from './tools';
import { stopReply, Transcript } from './transcript';

interface Assistant {
  entries: AiEntry[];
  reply?: string;
  activity?: string;
  notice?: AiNotice;
  isOpen: boolean;
  isExpanded: boolean;
  isBusy: boolean;
}

interface Conversation {
  transcript: Transcript;
  token: string | null;
  toolsHash: string;
  notes: string[];
  isApproved: boolean;
}

const CONSENT_VERSION = 3;
const MAX_ROUNDS = 12;
const SHORT_PREAMBLE = 80;
const RESET_MARGIN = 30;

const OPEN_CARD =
  'Not done yet. The card stays open: the user can still approve or cancel it. They sent this message instead.';

const NOTICES: Record<string, AiNotice> = {
  stopped: { text: 'assistant_stopped' },
  consent_required: { text: 'assistant_interrupted', action: 'retry' },
  interrupted: { text: 'assistant_interrupted', action: 'retry' },
  refusal: { text: 'assistant_refusal' },
  offline: { text: 'assistant_offline', action: 'retry' },
  message_in_progress: {
    text: 'assistant_other_reply',
    action: 'stop_and_send',
  },
  rate_limited: { text: 'assistant_busy', action: 'retry' },
  upstream_busy: { text: 'assistant_busy', action: 'retry' },
  paused: { text: 'assistant_paused', action: 'retry' },
  budget_exhausted: { text: 'assistant_limit' },
  plan_required: { text: 'assistant_plan' },
  assistant_disabled: { text: 'assistant_off' },
  write_disabled: { text: 'assistant_action_off' },
  too_long: { text: 'assistant_long', action: 'new_chat' },
  invalid_request: { text: 'assistant_chat_ended', action: 'new_chat' },
  conversation_not_found: {
    text: 'assistant_chat_ended',
    action: 'new_chat',
  },
  tools_changed: { text: 'assistant_tools_changed', action: 'new_chat' },
  switched: { text: 'assistant_company_switched', action: 'new_chat' },
  client_too_old: { text: 'assistant_update_app_panel', action: 'reload' },
  invalid: { text: 'ai_edit_unchanged' },
  refused: { text: 'ai_edit_unchanged' },
  rounds: { text: 'assistant_continue', action: 'continue' },
};

const UNTIL = ['paused', 'budget_exhausted'];

const RECORD_PATH =
  /^\/(invoice|quote|recurring_invoice|client|payment|product|project|task)s\/([A-Za-z0-9]{1,32})(?:\/|$)/;

const NOT_RECORDS = ['create', 'new', 'guided'];

const REFETCH_KEYS: RefetchKey[] = [
  'invoices',
  'quotes',
  'recurring_invoices',
  'clients',
  'payments',
  'products',
  'vendors',
  'expenses',
  'projects',
  'tasks',
];

const STATUSES: Record<AiWriteOutcome, AiChangeStatus> = {
  done: 'done',
  partial: 'done',
  failed: 'failed',
  unknown: 'unknown',
};

export const assistantAtom = atom<Assistant>({
  entries: [],
  isOpen: false,
  isExpanded: false,
  isBusy: false,
});

const prepared = new Map<string, AiPrepared>();

let conversation: Conversation | undefined;
let stopper = new AbortController();
let running = Promise.resolve();
let retry = () => running;
let blocking: string | undefined;
let entryCount = 0;

const read = () => {
  return getDefaultStore().get(assistantAtom);
};

export const update = (changes: Partial<Assistant>) => {
  getDefaultStore().set(assistantAtom, { ...read(), ...changes });
};

const append = (entry: AiEntry) => {
  update({ entries: [...read().entries, entry] });
};

const nextId = () => {
  entryCount += 1;

  return `entry-${entryCount}`;
};

const updateChange = (id: string, changes: Partial<AiChange>) => {
  update({
    entries: read().entries.map((entry) => {
      return entry.type === 'change' && entry.id === id
        ? { ...entry, ...changes }
        : entry;
    }),
  });
};

const startConversation = (): Conversation => {
  return {
    transcript: new Transcript(),
    token: currentToken(),
    toolsHash: companyUser().assistant?.tools_hash ?? '',
    notes: [],
    isApproved: false,
  };
};

const assertSameCompany = () => {
  if (conversation && conversation.token !== currentToken()) {
    throw new AiError('switched');
  }
};

const contextOf = (pathname: string) => {
  const [, type, id] = RECORD_PATH.exec(pathname) ?? [];

  const parts = [
    `date ${now().locale('en').format('YYYY-MM-DD (dddd)')}`,
    `tz ${timeZone()}`,
    `currency ${currencyOf()?.code}`,
    `locale ${i18next.language}`,
    ...(id && !NOT_RECORDS.includes(id) ? [`viewing ${type} ${id}`] : []),
  ];

  return `<context>${parts.join(' · ')}</context>`;
};

const activityOf = (calls: AiToolCall[]) => {
  const call = calls.find(({ name }) => !isChange(name));

  if (!call) {
    return t('ai_drafting');
  }

  return t(
    call.name.startsWith('explain_')
      ? 'assistant_tool_total'
      : `assistant_tool_${call.name}`
  );
};

const explain = (error: unknown) => {
  return error instanceof AiError
    ? error.message
    : 'The app could not do this. Tell the user.';
};

const showReply = (text: string, calls: AiToolCall[]) => {
  const isPreamble =
    calls.some(({ name }) => !isChange(name)) && text.length <= SHORT_PREAMBLE;

  update({ reply: undefined });

  if (text.trim() && !isPreamble) {
    append({ type: 'reply', id: nextId(), text: text.trim() });
  }
};

const replaces = (change: AiPrepared, tool: string, entry: AiEntry) => {
  if (
    entry.type !== 'change' ||
    entry.status !== 'ready' ||
    entry.tool !== tool
  ) {
    return false;
  }

  const earlier = prepared.get(entry.id);

  return Boolean(
    earlier?.logIds.some((id) => change.logIds.includes(id)) ||
      (!change.logIds.length &&
        entry.card.fields[0]?.text === change.card.fields[0]?.text)
  );
};

const proposeChange = async (
  { transcript }: Conversation,
  { id, name, input }: AiToolCall,
  earlier: AiEntry[]
) => {
  try {
    const change = await prepareChange(name, input);

    const replacedIds = earlier
      .filter((entry) => replaces(change, name, entry))
      .map((entry) => entry.id);

    prepared.set(id, change);

    update({
      entries: read().entries.filter((entry) => {
        return !replacedIds.includes(entry.id);
      }),
    });

    append({
      type: 'change',
      id,
      tool: name,
      status: 'ready',
      input,
      card: change.card,
    });
  } catch (error) {
    transcript.answer(id, explain(error), true);
  }
};

const answerCalls = async (
  current: Conversation,
  calls: AiToolCall[],
  answers: Map<string, AiAnswer>
) => {
  const { transcript } = current;
  const { entries } = read();

  await inParallel(
    calls.filter(({ name }) => !isChange(name)),
    async ({ id, name, input }) => {
      try {
        const { content, answer } = await runTool(name, input);

        transcript.answer(id, content);

        if (answer) {
          answers.set(name, answer);
        }
      } catch (error) {
        transcript.answer(id, explain(error), true);
      }
    }
  );

  for (const call of calls.filter(({ name }) => isChange(name))) {
    await proposeChange(current, call, entries);
  }
};

const converse = async (current: Conversation, signal: AbortSignal) => {
  const { transcript, toolsHash } = current;
  const answers = new Map<string, AiAnswer>();

  for (let round = 0; round < MAX_ROUNDS; round += 1) {
    let text = '';

    assertSameCompany();
    update({ activity: t('ai_thinking') });

    const calls = await transcript.readReply(toolsHash, signal, (reply) => {
      text = reply;
      update({ reply });
    });

    showReply(text, calls);

    if (!calls.length) {
      answers.forEach((answer) => {
        append({ type: 'answer', id: nextId(), ...answer });
      });

      return;
    }

    update({ activity: activityOf(calls) });

    await answerCalls(current, calls, answers);

    if (signal.aborted) {
      throw new AiError('stopped');
    }

    if (!transcript.isAnswered) {
      return;
    }

    transcript.queue();
  }

  throw new AiError('rounds');
};

const reply = async (current: Conversation, signal: AbortSignal) => {
  try {
    await converse(current, signal);
  } catch (error) {
    const details = error instanceof AiError ? error.details : {};
    const { assistant } = companyUser();

    if (!assistant || !details.toolsHash) {
      throw error;
    }

    store.dispatch(
      updateAssistant({
        ...assistant,
        tools_hash: details.toolsHash,
        tools_hash_read: details.toolsHashRead ?? assistant.tools_hash_read,
      })
    );

    if (!current.transcript.isNew) {
      throw error;
    }

    current.toolsHash = details.toolsHash;

    await converse(current, signal);
  }
};

const noticeOf = (error: unknown): AiNotice => {
  const failure = error instanceof AiError ? error : new AiError('');
  const { type, details } = failure;
  const { assistant } = companyUser();
  const notice = NOTICES[type] ?? { text: 'assistant_error', action: 'retry' };

  if (assistant && type === 'consent_required') {
    store.dispatch(updateAssistant({ ...assistant, consented_version: null }));
  }

  if (type === 'message_in_progress') {
    blocking = details.messageId;
  }

  if (details.retryAfter && UNTIL.includes(type)) {
    const seconds = details.retryAfter + RESET_MARGIN;

    return { ...notice, until: Date.now() + seconds * 1000 };
  }

  return notice;
};

const work = async (begin?: (current: Conversation) => unknown) => {
  const current = conversation ?? startConversation();

  conversation = current;
  stopper = new AbortController();
  retry = () => run(begin);

  update({ isBusy: true, notice: undefined, activity: t('ai_thinking') ?? '' });

  try {
    assertSameCompany();

    await loadStatics();
    await begin?.(current);

    retry = () => run();
    current.isApproved = false;

    await reply(current, stopper.signal);
  } catch (error) {
    if (stopper.signal.aborted) {
      showReply(read().reply ?? '', []);
    }

    update({ reply: undefined, notice: noticeOf(error) });
  }

  update({ isBusy: false, activity: undefined });
};

const run = (begin?: (current: Conversation) => unknown) => {
  running = work(begin);

  return running;
};

const proceed = async ({ transcript, isApproved }: Conversation) => {
  if (isApproved && transcript.isAnswered) {
    await run(() => transcript.queue());
  }
};

const finish = async (
  change: AiChange,
  { outcome, content, receipt }: AiSettled
) => {
  const current = conversation ?? startConversation();

  const text = change.isEdited
    ? `The user edited it on the card before approving. ${content}`
    : content;

  updateChange(change.id, { status: STATUSES[outcome] });
  append({ type: 'receipt', id: nextId(), ...receipt });
  $refetch(REFETCH_KEYS);

  if (current.transcript.answer(change.id, text, outcome === 'failed')) {
    current.isApproved = true;

    await proceed(current);
  } else {
    current.notes.push(`[App] ${change.card.title}: ${text}`);
  }
};

const execute = async (
  { id, tool }: AiChange,
  { call, logIds, settle }: AiPrepared
) => {
  const { write_id } = await logWrite({
    tool,
    ids: logIds,
    tool_use_id: id,
    args_hash: sha256(JSON.stringify(call)),
  });

  const settled = await settle(
    await callTool<AiRecord>(call).then(
      (body) => ({ body }),
      (error: AiError) => ({ error })
    )
  );

  settleWrite(write_id, {
    outcome: settled.outcome,
    executed_ids: settled.executedIds,
    skipped_ids: settled.skippedIds,
  }).catch(() => undefined);

  return settled;
};

const carryOut = async (change: AiChange) => {
  assertSameCompany();

  const fresh = await prepareChange(change.tool, change.input);

  prepared.set(change.id, fresh);

  if (isEqual(fresh.card, change.card)) {
    return execute(change, fresh);
  }

  updateChange(change.id, { status: 'ready', card: fresh.card });
  toast.info('ai_plan_changed');
};

const giveUp = (change: AiChange, error: AiError) => {
  if (['invalid', 'refused'].includes(error.type)) {
    return notDone(t('assistant_skip_changed'), error.message);
  }

  updateChange(change.id, { status: 'ready' });
  toast.error(noticeOf(error).text);
};

export const confirm = async (change: AiChange) => {
  update({ isBusy: true });
  updateChange(change.id, { status: 'executing' });

  const settled = await carryOut(change).catch((error) =>
    giveUp(change, error)
  );

  update({ isBusy: false });

  if (settled) {
    await finish(change, settled);
  }
};

export const cancel = async (change: AiChange) => {
  const current = conversation ?? startConversation();

  updateChange(change.id, { status: 'cancelled' });

  if (current.transcript.answer(change.id, 'The user declined it.')) {
    await proceed(current);
  } else {
    current.notes.push(`[App] ${change.card.title}: the user declined it.`);
  }
};

export const edit = async (change: AiChange, key: string, text: string) => {
  update({ isBusy: true });

  try {
    assertSameCompany();

    const input = text
      ? { ...change.input, [key]: parseField(change.tool, key, text) }
      : omit(change.input, key);

    const { card, ...rest } = await prepareChange(change.tool, input);

    prepared.set(change.id, { card, ...rest });
    updateChange(change.id, { input, card, isEdited: true });
  } catch (error) {
    toast.error(noticeOf(error).text);
  }

  update({ isBusy: false });
};

export const openDraft = async ({ id }: AiChange) => {
  update({ isBusy: true });

  const draft = await prepared
    .get(id)
    ?.draft?.()
    .catch(() => {
      toast.error();
    });

  update({ isBusy: false });

  return draft ?? undefined;
};

export const completeDraft = async (id: string, invoice: Invoice) => {
  await running;

  const data = await readRecord('invoice', invoice.id).catch(() => invoice);
  const settled = await prepared.get(id)?.settle({ body: { data } });
  const change = read().entries.find((entry) => entry.id === id);

  if (change?.type === 'change' && settled) {
    await finish(change, {
      ...settled,
      content: `The user saved it from the editor. ${settled.content}`,
      receipt: { ...settled.receipt, note: undefined },
    });
  }
};

export const send = async (text: string, pathname: string) => {
  update({ isOpen: true });
  append({ type: 'message', id: nextId(), text });

  await run((current) => {
    const context = [contextOf(pathname), ...current.notes].join('\n');

    current.transcript.queue({ text, context }, OPEN_CARD);
    current.notes = [];
  });
};

export const resume = () => {
  return retry();
};

export const stopOtherAndSend = () => {
  const other = blocking;

  if (!other) {
    return resume();
  }

  return run(() => stopReply(other));
};

export const stop = () => {
  stopper.abort();
};

const reset = () => {
  conversation = undefined;

  prepared.clear();
  update({ entries: [], notice: undefined });
};

export const newChat = () => {
  const conversationId = conversation?.transcript.conversationId;

  reset();

  if (conversationId) {
    deleteConversation(conversationId).catch(() => undefined);
  }
};

export const agree = async () => {
  try {
    const { assistant } = await giveConsent(CONSENT_VERSION);

    store.dispatch(updateAssistant(assistant));
  } catch (error) {
    toast.error(noticeOf(error).text);
  }
};

export const turnOff = async () => {
  try {
    const { assistant } = await withdrawConsent();

    reset();
    update({ isOpen: false, isExpanded: false });
    store.dispatch(updateAssistant(assistant));
  } catch (error) {
    toast.error(noticeOf(error).text);
  }
};
