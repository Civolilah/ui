/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import dayjs from 'dayjs';
import { t } from 'i18next';
import { groupBy, sumBy, uniq, uniqBy } from 'lodash';
import { trans } from '$app/common/helpers';
import { Permissions } from '$app/common/hooks/permissions/useHasPermission';
import {
  AiItem,
  AiRecordType,
  AiRow,
  AiWriteOutcome,
} from '$app/common/interfaces/ai';
import { Client } from '$app/common/interfaces/client';
import { ClientContact } from '$app/common/interfaces/client-contact';
import { Task } from '$app/common/interfaces/task';
import { AiError, callTool } from '$app/common/queries/ai';
import { isTaskRunning } from '$app/pages/tasks/common/helpers/calculate-entity-state';
import {
  formatHoursMinutes,
  parseTimeLog,
} from '$app/pages/tasks/common/helpers/calculate-time';
import { can, company, money, today, userId } from '../context';
import { ids, oneOf } from '../input';
import { indexCall } from '../reads';
import {
  AiRecord,
  currencyIdOf,
  inParallel,
  labels,
  RECORDS,
  readRecord,
  remember,
  rowOf,
  settingOf,
  workedSeconds,
} from '../records';
import { AiPage } from '../results';
import {
  AiCallResult,
  AiChangeTool,
  AiPrepared,
  AiSettled,
  assertEnabled,
  field,
  invalid,
  notDone,
  undoNote,
} from './change';
import { contactLabel, recipientsOf } from './recipients';

type Rule = [boolean, string];

interface Bulk {
  type: AiRecordType;
  action: string;
  title: string[];
  effect: string;
  risk: string[];
  undo?: string;
  done: string;
  report: string;
  emailType?: string;
  sendsEmail?: boolean;
  query?: Record<string, string>;
  rules: (record: AiRecord) => Rule[];
  warnings?: (record: AiRecord) => Rule[];
  notes?: (records: AiRecord[]) => string[];
  isDone: (record: AiRecord) => boolean;
}

interface Row {
  id: string;
  record?: AiRecord;
  recipients?: ClientContact[];
  reason?: string;
}

interface Settled {
  record: AiRecord;
  state: 'done' | 'skipped' | 'unknown';
}

const ARCHIVABLE: AiRecordType[] = [
  'invoice',
  'quote',
  'client',
  'product',
  'payment',
  'task',
  'expense',
  'project',
  'vendor',
];

const SUMMED: AiRecordType[] = ['invoice', 'quote', 'payment'];
const REMINDERS = ['first_reminder', 'second_reminder', 'third_reminder'];
const OUTWARD = ['assistant_risk_outward', 'assistant_risk_outward_many'];
const BOOKS = ['assistant_risk_books', 'assistant_risk_books'];
const INTERNAL = ['assistant_risk_internal', 'assistant_risk_internal'];

const INTERNAL_UNDO = [
  'assistant_risk_internal_undo',
  'assistant_risk_internal_undo',
];

const NAMED_RECORDS = 3;

const firstOf = (rules: Rule[]) => {
  return rules.find(([applies]) => applies)?.[1];
};

const isDraft = ({ status_id }: AiRecord) => {
  return status_id === '1';
};

const isOpen = ({ status_id }: AiRecord) => {
  return ['2', '3'].includes(status_id);
};

const isExpired = ({ status_id, due_date }: AiRecord) => {
  return status_id === '-1' || (Boolean(due_date) && due_date < today());
};

const isSent = (record: AiRecord) => {
  return !isDraft(record) && !record.is_deleted;
};

const isConverted = ({ status_id, invoice_id }: AiRecord) => {
  return status_id === '4' || Boolean(invoice_id);
};

const isRunning = (record: AiRecord) => {
  return isTaskRunning(record as Task);
};

const isBooked = ({ time_log }: AiRecord) => {
  return parseTimeLog(time_log).some(([start, end]) => {
    return Math.max(start, end) > dayjs().unix();
  });
};

const isVerifactu = () => {
  return company().settings.e_invoice_type === 'VERIFACTU';
};

const filesEInvoices = () => {
  const { settings, tax_data } = company();

  return (
    isVerifactu() ||
    (settings.e_invoice_type === 'PEPPOL' && Boolean(tax_data?.acts_as_sender))
  );
};

const isUnfiled = ({ backup }: AiRecord) => {
  return filesEInvoices() && !backup?.guid;
};

const isAutoBilled = (record: AiRecord) => {
  return (
    record.auto_bill === 'always' ||
    (record.auto_bill !== 'off' && Boolean(record.auto_bill_enabled)) ||
    Boolean(record.schedule?.some(({ auto_bill }: AiRecord) => auto_bill))
  );
};

const chargesWhenRestored = async (type: AiRecordType, record: AiRecord) => {
  if (type !== 'client') {
    return (
      type === 'invoice' && Number(record.status_id) < 4 && isAutoBilled(record)
    );
  }

  if (!can('view_invoice') || !can('view_recurring_invoice')) {
    return true;
  }

  const list = (tool: string, status: string) => {
    return callTool<AiPage>(
      indexCall(tool, {
        client_id: record.id,
        client_status: status,
        status: 'active',
        per_page: 100,
      })
    );
  };

  const pages = await Promise.all([
    list('recurring_invoices', 'active'),
    list('invoices', 'unpaid'),
  ]);

  return pages.some(({ data, meta }) => {
    return meta.pagination.total > data.length || data.some(isAutoBilled);
  });
};

const invoiceRules = ({ status_id }: AiRecord): Rule[] => {
  return [
    [status_id === '5', 'assistant_skip_cancelled'],
    [status_id === '6', 'assistant_skip_reversed'],
  ];
};

const quoteRules = (record: AiRecord): Rule[] => {
  return [
    [isConverted(record), 'assistant_quote_converted'],
    [record.status_id === '6', 'assistant_skip_cancelled'],
  ];
};

const chargedWhenDue = (record: AiRecord): Rule => {
  return [
    isDraft(record) && Boolean(record.auto_bill_enabled) && record.amount > 0,
    'assistant_auto_bill_on',
  ];
};

const rejected = ({ status_id }: AiRecord): Rule => {
  return [status_id === '5', 'assistant_quote_rejected'];
};

const notYours = ({ user_id, assigned_user_id }: AiRecord): Rule => {
  return [
    (assigned_user_id || user_id) !== userId(),
    'assistant_task_not_yours',
  ];
};

const clientsWith = (records: AiRecord[], settings: string[]) => {
  const clients: Client[] = records.flatMap(({ client }) => client ?? []);

  return uniqBy(clients, 'id')
    .filter((client) => settings.some((key) => settingOf(client, key)))
    .map(({ display_name }) => display_name);
};

const remindersNote = (settings: string[]) => {
  return (records: AiRecord[]) => {
    return clientsWith(records, settings).length
      ? [t('assistant_starts_reminders')]
      : [];
  };
};

const BULKS: Record<string, Bulk> = {
  mark_invoices_paid: {
    type: 'invoice',
    action: 'mark_paid',
    title: ['assistant_mark_paid_one', 'assistant_mark_paid_many'],
    effect: 'assistant_mark_paid_sub',
    risk: BOOKS,
    undo: 'assistant_mark_invoices_paid_undo',
    done: 'assistant_mark_invoices_paid_done',
    report: 'Marked paid',
    rules: (record) => [
      ...invoiceRules(record),
      [record.status_id === '4', 'assistant_skip_paid'],
      [Boolean(record.is_locked), 'assistant_skip_locked'],
      [
        (isVerifactu() && record.amount < 0) ||
          (filesEInvoices() && isDraft(record)),
        'assistant_einvoice_skip',
      ],
    ],
    notes: (records) =>
      clientsWith(records, ['send_email_on_mark_paid']).map((client) =>
        trans('assistant_receipt_to', { client })
      ),
    isDone: ({ status_id }) => status_id === '4',
  },
  email_invoices: {
    type: 'invoice',
    action: 'email',
    emailType: 'invoice',
    sendsEmail: true,
    title: ['assistant_send_one', 'assistant_send_many'],
    effect: 'assistant_email_sub',
    risk: OUTWARD,
    done: 'assistant_email_invoices_done',
    report: 'Emailed',
    rules: (record) => [
      ...invoiceRules(record),
      [isUnfiled(record), 'assistant_einvoice_skip'],
    ],
    warnings: (record) => [chargedWhenDue(record)],
    isDone: isSent,
  },
  send_invoice_reminders: {
    type: 'invoice',
    action: 'email',
    sendsEmail: true,
    title: ['assistant_remind_one', 'assistant_remind_many'],
    effect: 'assistant_remind_sub',
    risk: OUTWARD,
    done: 'assistant_send_invoice_reminders_done',
    report: 'Sent a reminder for',
    rules: (record) => [
      ...invoiceRules(record),
      [record.status_id === '4', 'assistant_skip_paid'],
      [isDraft(record), 'assistant_skip_reminder_draft'],
      [isUnfiled(record), 'assistant_einvoice_skip'],
    ],
    warnings: ({ partial, partial_due_date, due_date }) => [
      [
        ((partial > 0 && partial_due_date) || due_date || '') > today(),
        'assistant_not_due_yet',
      ],
    ],
    isDone: isSent,
  },
  mark_invoices_sent: {
    type: 'invoice',
    action: 'mark_sent',
    title: ['assistant_mark_sent_one', 'assistant_mark_sent_many'],
    effect: 'assistant_mark_invoices_sent_effect',
    risk: BOOKS,
    undo: 'assistant_mark_invoices_sent_undo',
    done: 'assistant_mark_invoices_sent_done',
    report: 'Marked sent (no email)',
    rules: (record) => [
      ...invoiceRules(record),
      [!isDraft(record), 'assistant_skip_already_sent'],
      [isUnfiled(record), 'assistant_einvoice_skip'],
    ],
    warnings: (record) => [chargedWhenDue(record)],
    notes: remindersNote([
      'enable_reminder1',
      'enable_reminder2',
      'enable_reminder3',
      'enable_reminder_endless',
    ]),
    isDone: isSent,
  },
  email_quotes: {
    type: 'quote',
    action: 'email',
    emailType: 'quote',
    sendsEmail: true,
    title: ['assistant_send_one', 'assistant_email_quotes_primary_many'],
    effect: 'assistant_email_quotes_effect',
    risk: OUTWARD,
    done: 'assistant_email_invoices_done',
    report: 'Emailed',
    rules: (record) => [
      ...quoteRules(record),
      [isExpired(record), 'assistant_quote_expired'],
    ],
    warnings: (record) => [rejected(record)],
    isDone: isSent,
  },
  mark_quotes_sent: {
    type: 'quote',
    action: 'mark_sent',
    title: [
      'assistant_mark_sent_one',
      'assistant_mark_quotes_sent_primary_many',
    ],
    effect: 'assistant_mark_quotes_sent_effect',
    risk: [
      'assistant_mark_quotes_sent_risk',
      'assistant_mark_quotes_sent_risk_many',
    ],
    undo: 'assistant_mark_quotes_sent_undo',
    done: 'assistant_mark_invoices_sent_done',
    report: 'Marked sent (no email)',
    rules: (record) => [
      ...quoteRules(record),
      [!isDraft(record), 'assistant_skip_already_sent'],
      [isExpired(record), 'assistant_quote_expired'],
    ],
    notes: remindersNote(['enable_quote_reminder1']),
    isDone: isSent,
  },
  convert_quotes: {
    type: 'quote',
    action: 'convert_to_invoice',
    title: ['convert_to_invoice', 'assistant_convert_quotes_primary_many'],
    effect: 'assistant_convert_quotes_effect',
    risk: [
      'assistant_convert_quotes_risk',
      'assistant_convert_quotes_risk_many',
    ],
    undo: 'assistant_convert_quotes_undo',
    done: 'assistant_convert_quotes_done',
    report: 'Converted',
    rules: (record) => [
      ...quoteRules(record),
      [
        !['3', '5'].includes(record.status_id) && isExpired(record),
        'assistant_quote_expired',
      ],
    ],
    warnings: (record) => [
      rejected(record),
      [
        record.line_items.some(({ is_optional }: AiRecord) => is_optional),
        'assistant_quote_options',
      ],
    ],
    isDone: isConverted,
  },
  email_payment_receipts: {
    type: 'payment',
    action: 'email',
    sendsEmail: true,
    title: ['assistant_receipts_one', 'assistant_receipts_many'],
    effect: 'assistant_receipts_effect',
    risk: OUTWARD,
    done: 'assistant_receipts_done',
    report: 'Emailed the receipt of payment',
    query: { include: 'client.group_settings,invoices' },
    rules: ({ status_id }) => [
      [status_id === '2', 'assistant_skip_cancelled'],
      [status_id === '3', 'assistant_payment_failed'],
      [status_id === '6', 'assistant_payment_refunded'],
      [!['4', '5'].includes(status_id), 'assistant_payment_pending'],
    ],
    warnings: ({ status_id }) => [
      [status_id === '5', 'assistant_payment_part_refunded'],
    ],
    isDone: ({ is_deleted }) => !is_deleted,
  },
  start_tasks: {
    type: 'task',
    action: 'start',
    title: ['assistant_start_tasks_one', 'assistant_start_tasks_many'],
    effect: 'assistant_start_tasks_effect',
    risk: INTERNAL_UNDO,
    undo: 'assistant_start_tasks_undo',
    done: 'assistant_start_tasks_done',
    report: 'Started the timer of',
    rules: (record) => [
      [record.archived_at > 0, 'assistant_task_archived'],
      [Boolean(record.invoice_id), 'assistant_task_invoiced'],
      [isRunning(record), 'assistant_task_running'],
      [isBooked(record), 'assistant_task_booked'],
    ],
    warnings: (record) => [notYours(record)],
    isDone: isRunning,
  },
  stop_tasks: {
    type: 'task',
    action: 'stop',
    title: ['assistant_stop_tasks_one', 'assistant_stop_tasks_many'],
    effect: 'assistant_stop_tasks_effect',
    risk: INTERNAL_UNDO,
    undo: 'assistant_stop_tasks_undo',
    done: 'assistant_stop_tasks_done',
    report: 'Stopped the timer of',
    rules: (record) => [[!isRunning(record), 'assistant_task_not_running']],
    warnings: (record) => [notYours(record)],
    isDone: (record) => !isRunning(record),
  },
};

const archiveOf = (type: AiRecordType): Bulk => {
  return {
    type,
    action: 'archive',
    title: ['assistant_archive_many', 'assistant_archive_many'],
    effect: 'assistant_archive_effect',
    risk: INTERNAL,
    undo: 'assistant_archive_undo',
    done: 'assistant_archive_done',
    report: `Archived ${type}`,
    rules: (record) => [
      [record.is_deleted, 'assistant_skip_deleted'],
      [record.archived_at > 0, 'assistant_skip_archived'],
      [type === 'task' && isRunning(record), 'assistant_task_stop_first'],
    ],
    notes: (records) => {
      const note = firstOf([
        [type === 'client', 'assistant_archive_client_cards'],
        [
          type === 'invoice' && records.some(isOpen),
          'assistant_archive_invoice',
        ],
        [type === 'quote' && records.some(isOpen), 'assistant_archive_quote'],
      ]);

      return note ? [t(note)] : [];
    },
    isDone: ({ archived_at, is_deleted }) => archived_at > 0 && !is_deleted,
  };
};

const restoreOf = (type: AiRecordType): Bulk => {
  return {
    type,
    action: 'restore',
    title: ['assistant_restore_many', 'assistant_restore_many'],
    effect: 'assistant_restore_effect',
    risk: ['invoice', 'quote', 'client'].includes(type)
      ? ['assistant_restore_risk', 'assistant_restore_risk_many']
      : INTERNAL,
    done: 'assistant_restore_done',
    report: `Restored ${type}`,
    query: type === 'invoice' ? { show_schedule: 'true' } : undefined,
    rules: ({ is_deleted, archived_at }) => [
      [is_deleted, 'assistant_restore_deleted'],
      [!archived_at, 'assistant_skip_not_archived'],
    ],
    isDone: ({ archived_at, is_deleted }) => !archived_at && !is_deleted,
  };
};

const readRow = async (bulk: Bulk, id: string): Promise<Row> => {
  const { type, action, sendsEmail } = bulk;
  const reachesClient = sendsEmail || action === 'convert_to_invoice';

  try {
    const record = await readRecord(type, id, bulk.query);
    const recipients = sendsEmail ? recipientsOf(type, record) : undefined;

    const reason = firstOf([
      ...bulk.rules(record),
      [record.is_deleted, 'assistant_skip_deleted'],
      [!can(`edit_${type}` as Permissions, record), 'assistant_skip_no_edit'],
      [
        Boolean(reachesClient && record.client?.is_deleted),
        'assistant_client_archived',
      ],
      [
        recipients?.length === 0,
        type === 'payment'
          ? 'assistant_receipt_no_recipient'
          : 'assistant_skip_no_contact',
      ],
      [
        action === 'restore' && (await chargesWhenRestored(type, record)),
        'assistant_restore_charges',
      ],
    ]);

    return { id, record, recipients, reason };
  } catch (error) {
    if ((error as AiError).type !== 'refused') {
      throw error;
    }

    return { id, reason: 'assistant_skip_not_found' };
  }
};

const labelOf = (type: AiRecordType, { id, record }: Row) => {
  return record
    ? RECORDS[type].label(record)
    : (labels.get(`${type}:${id}`) ?? id);
};

const taskDetail = (record: AiRecord) => {
  const running = parseTimeLog(record.time_log).find(([, end]) => !end);

  return running
    ? `${t('start_time')} ${dayjs.unix(running[0]).format('HH:mm')}`
    : formatHoursMinutes(workedSeconds(record));
};

const detailOf = (type: AiRecordType, { record, recipients }: Row) => {
  if (!record || type === 'task') {
    return record && taskDetail(record);
  }

  return recipients
    ? recipients.map(contactLabel).join(', ')
    : rowOf(type, record).detail;
};

const itemOf = (bulk: Bulk, row: Row): AiItem => {
  const { record, reason } = row;
  const shown: Partial<AiRow> = record ? rowOf(bulk.type, record) : {};

  const warning = record && !reason && firstOf(bulk.warnings?.(record) ?? []);

  return {
    label: [labelOf(bulk.type, row), shown.title].filter(Boolean).join(' · '),
    detail: reason ? undefined : detailOf(bulk.type, row),
    value: shown.amount,
    skipped: reason && t(reason),
    warning: warning ? t(warning) : undefined,
  };
};

const totalsOf = (type: AiRecordType, records: AiRecord[]) => {
  const { amount } = RECORDS[type];

  if (!amount || !SUMMED.includes(type) || records.length < 2) {
    return undefined;
  }

  const groups = groupBy(records, (record) => currencyIdOf(type, record));

  return Object.entries(groups).map(([currencyId, group]) => {
    return field(
      `total-${currencyId}`,
      t('total'),
      money(sumBy(group, amount), currencyId)
    );
  });
};

const namesOf = (names: string[]) => {
  const shown = names.slice(0, NAMED_RECORDS).join(', ');

  return names.length > NAMED_RECORDS
    ? trans('assistant_and_more', {
        names: shown,
        count: names.length - NAMED_RECORDS,
      })
    : shown;
};

const leftOutText = (type: AiRecordType, rows: Row[]) => {
  const reasons = rows.map((row) => {
    return `${labelOf(type, row)} (${t(row.reason as string)})`;
  });

  return reasons.length ? `Not done: ${reasons.join(', ')}.` : '';
};

const outcomeOf = (settled: Settled[]): AiWriteOutcome => {
  const has = (state: Settled['state']) => {
    return settled.some((item) => item.state === state);
  };

  if (has('done')) {
    return has('skipped') || has('unknown') ? 'partial' : 'done';
  }

  return has('unknown') ? 'unknown' : 'failed';
};

const settleRecord = async (
  bulk: Bulk,
  record: AiRecord,
  { body, error }: AiCallResult
): Promise<Settled> => {
  const answered: AiRecord[] =
    bulk.action === 'convert_to_invoice' ? [] : (body?.data ?? []);

  const after =
    answered.find(({ id }) => id === record.id) ??
    (await readRecord(bulk.type, record.id).catch(() => undefined));

  if (!after || (error && (bulk.sendsEmail || !bulk.isDone(after)))) {
    return { record, state: 'unknown' };
  }

  return {
    record: { ...record, ...after },
    state: bulk.isDone(after) ? 'done' : 'skipped',
  };
};

const resultOf = async (type: AiRecordType, record: AiRecord) => {
  if (!record.invoice_id || type !== 'quote') {
    remember(type, record);

    const { label } = rowOf(type, record);

    return {
      row: rowOf(type, record),
      text: record.number ? label : `${label} (${record.id})`,
    };
  }

  const invoice = await readRecord('invoice', record.invoice_id).catch(
    () => undefined
  );

  return {
    row: invoice ? rowOf('invoice', invoice) : rowOf(type, record),
    text: `quote ${record.number} is now draft invoice ${invoice?.number ?? ''} (invoice id ${record.invoice_id})`,
  };
};

const logIdOf = ({ type, action }: Bulk, id: string) => {
  return action === 'archive' || action === 'restore' ? `${type}:${id}` : id;
};

const settleBulk = (bulk: Bulk, rows: Row[], targets: AiRecord[]) => {
  const { type, undo } = bulk;
  const leftOut = rows.filter(({ reason }) => reason);

  return async (result: AiCallResult): Promise<AiSettled> => {
    if (result.error?.type === 'refused') {
      return notDone(result.error.message);
    }

    const settled = await inParallel(targets, (record) =>
      settleRecord(bulk, record, result)
    );

    const recordsIn = (state: Settled['state']) => {
      return settled
        .filter((item) => item.state === state)
        .map(({ record }) => record);
    };

    const done = recordsIn('done');
    const unknown = recordsIn('unknown');
    const skipped: Row[] = recordsIn('skipped').map((record) => ({
      id: record.id,
      record,
      reason: 'assistant_skip_changed',
    }));

    const results = await inParallel(done, (record) => resultOf(type, record));
    const outcome = outcomeOf(settled);
    const unconfirmed = unknown.map((record) => RECORDS[type].label(record));

    const title = done.length
      ? trans(bulk.done, {
          records: namesOf(results.map(({ row }) => row.label)),
        })
      : t(
          unknown.length
            ? 'assistant_unknown_any'
            : 'assistant_nothing_left_any'
        );

    return {
      outcome,
      content: [
        done.length &&
          `${bulk.report}: ${results.map(({ text }) => text).join(', ')}.`,
        leftOutText(type, [...leftOut, ...skipped]),
        unconfirmed.length &&
          `Not confirmed (the server's answer was lost; do not retry, ask the user to check): ${unconfirmed.join(', ')}.`,
      ]
        .filter(Boolean)
        .join(' '),
      executedIds: done.map(({ id }) => logIdOf(bulk, id)),
      skippedIds: skipped.map(({ id }) => logIdOf(bulk, id)),
      receipt: {
        status: outcome,
        title,
        records: results.map(({ row }) => row),
        skipped: [
          ...[...leftOut, ...skipped].map((row) => itemOf(bulk, row)),
          ...unconfirmed.map((label) => ({
            label,
            skipped: t('assistant_unconfirmed') ?? '',
          })),
        ],
        note: done.length && undo ? undoNote(undo) : undefined,
      },
    };
  };
};

const prepareBulk = async (
  bulk: Bulk,
  requested: string[],
  reminder?: number
): Promise<AiPrepared> => {
  const { type, action, undo } = bulk;

  assertEnabled(type);

  if (action === 'convert_to_invoice') {
    assertEnabled('invoice');
  }

  if (action === 'mark_paid' && !can('create_payment')) {
    throw invalid('The user is not allowed to enter payments.');
  }

  const rows = await inParallel(uniq(requested), (id) => readRow(bulk, id));

  const targets = rows.flatMap(({ record, reason }) =>
    record && !reason ? record : []
  );

  if (!targets.length) {
    throw invalid(`Nothing to do. ${leftOutText(type, rows)}`);
  }

  const level =
    reminder ??
    Math.min(
      ...targets.map(({ reminder1_sent, reminder2_sent }) => {
        return [reminder1_sent, reminder2_sent].filter(Boolean).length + 1;
      })
    );

  const isReminder = bulk.sendsEmail && type === 'invoice' && !bulk.emailType;
  const emailType = isReminder ? `reminder${level}` : bulk.emailType;
  const targetIds = targets.map(({ id }) => id);
  const clients = uniq(targets.map(({ client_id }) => client_id));

  return {
    card: {
      type,
      title: trans(bulk.title[targets.length > 1 ? 1 : 0], {
        count: targets.length,
        records:
          targets.length > 1
            ? `${targets.length} ${t(RECORDS[type].tool)}`
            : t(type),
      }),
      effect: t(bulk.effect),
      risk: trans(bulk.risk[clients.length > 1 ? 1 : 0], {
        undo: undo ? t(undo) : '',
      }),
      fields: isReminder
        ? [field('template', t('template'), t(REMINDERS[level - 1]))]
        : [],
      items: rows.map((row) => itemOf(bulk, row)),
      totals: totalsOf(type, targets),
      warnings: bulk.notes?.(targets) ?? [],
    },
    call: {
      tool: RECORDS[type].tool,
      operation: 'bulk',
      data: {
        action,
        ids: targetIds,
        ...(emailType && { email_type: emailType }),
      },
    },
    logIds: targetIds.map((id) => logIdOf(bulk, id)),
    settle: settleBulk(bulk, rows, targets),
  };
};

const bulkTool = (name: string): AiChangeTool => {
  const bulk = BULKS[name];
  const key = `${bulk.type}_ids`;

  return {
    shape: {
      [key]: ids,
      ...(name === 'send_invoice_reminders' && { reminder: oneOf([1, 2, 3]) }),
    },
    required: [key],
    prepare: (input) => prepareBulk(bulk, input[key], input.reminder),
  };
};

const archivalTool = (bulkOf: (type: AiRecordType) => Bulk): AiChangeTool => {
  return {
    shape: { record_type: oneOf(ARCHIVABLE), record_ids: ids },
    required: ['record_type', 'record_ids'],
    prepare: ({ record_type, record_ids }) =>
      prepareBulk(bulkOf(record_type), record_ids),
  };
};

export const BULK_CHANGES: Record<string, AiChangeTool> = {
  ...Object.fromEntries(
    Object.keys(BULKS).map((name) => [name, bulkTool(name)])
  ),
  archive_records: archivalTool(archiveOf),
  restore_records: archivalTool(restoreOf),
};
