/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { AxiosError } from 'axios';
import { t } from 'i18next';
import { v4 } from 'uuid';
import {
  AiAccess,
  AiCreated,
  AiEvent,
  AiFailure,
  AiPlan,
  AiPlanStatus,
  AiQuestion,
} from '$app/common/interfaces/ai';
import { ValidationBag } from '$app/common/interfaces/validation-bag';
import { canCreateClients, currencyCode, english } from './context';
import { isMissing, questionOf, resolve } from './fields';
import { isConfigured } from './llm';
import { Module, Values } from './module';
import { modules } from './modules';
import {
  editValues,
  extractValues,
  outline,
  respond,
  route,
  translate,
} from './understand';

export { usage } from './llm';

interface Conversation {
  messages: string[];
  language: string;
  plan?: Plan;
}

interface Plan {
  id: string;
  conversation: Conversation;
  module: Module;
  status: AiPlanStatus;
  version: number;
  values: Values;
  question?: AiQuestion;
  data?: unknown;
}

const HISTORY = 6;

const conversations = new Map<string, Conversation>();
const plans = new Map<string, Plan>();

const conversationOf = (id: string) => {
  const conversation = conversations.get(id) ?? {
    messages: [],
    language: 'English',
  };

  conversations.set(id, conversation);

  return conversation;
};

const activePlan = ({ plan }: Conversation) => {
  return plan?.status === 'collecting' || plan?.status === 'ready'
    ? plan
    : undefined;
};

const createPlan = (conversation: Conversation, module: Module): Plan => {
  return {
    id: v4(),
    conversation,
    module,
    status: 'collecting',
    version: 0,
    values: {},
  };
};

const activate = (plan: Plan) => {
  const active = activePlan(plan.conversation);

  plans.set(plan.id, plan);
  plan.conversation.plan = plan;

  if (!active || active === plan) {
    return undefined;
  }

  active.status = 'cancelled';

  return active;
};

const planEvent = (plan: Plan): AiPlan => {
  return {
    type: 'plan',
    planId: plan.id,
    version: plan.version,
    module: plan.module.key,
    status: plan.status,
    summary: plan.module.summary(plan.data),
    warnings: plan.module.validate(plan.data),
    editable: plan.status === 'ready',
  };
};

const ask = async (plan: Plan, question: AiQuestion) => {
  const text = await translate(question.text, plan.conversation.language);

  plan.status = 'collecting';
  plan.question = { ...question, text };
  plan.conversation.messages.push(`Assistant: ${text}`);

  return plan.question;
};

const apply = async (plan: Plan, extracted: Values) => {
  const questions: AiQuestion[] = [];

  for (const field of plan.module.fields) {
    const resolution = await resolve(field, extracted[field.key], plan.values);

    if (resolution && 'question' in resolution) {
      delete plan.values[field.key];
      questions.push({
        type: 'question',
        field: field.key,
        ...resolution.question,
      });
    } else if (resolution) {
      plan.values[field.key] = resolution.value;
    }
  }

  return questions;
};

const forget = (plan: Plan, keys: unknown) => {
  for (const field of plan.module.fields) {
    if (!field.required && Array.isArray(keys) && keys.includes(field.key)) {
      delete plan.values[field.key];
    }
  }
};

const messageOf = (error: unknown) => {
  const bag = (error as AxiosError<ValidationBag>).response?.data;

  return (
    Object.values(bag?.errors ?? {}).flat()[0] ??
    bag?.message ??
    (error as Error).message
  );
};

const review = async (
  plan: Plan,
  questions: AiQuestion[] = []
): Promise<AiEvent> => {
  const field = plan.module.fields.find((item) => isMissing(item, plan.values));

  if (field) {
    return ask(
      plan,
      questions.find((question) => question.field === field.key) ??
        (await questionOf(field))
    );
  }

  plan.data = await plan.module.prepare(plan.values);
  plan.status = 'ready';
  plan.version += 1;
  plan.question = undefined;

  return planEvent(plan);
};

export async function* sendMessage(
  conversationId: string,
  text: string,
  value?: string
): AsyncGenerator<AiEvent> {
  const conversation = conversationOf(conversationId);
  const history = conversation.messages.slice(-HISTORY);
  const active = activePlan(conversation);

  conversation.messages.push(`User: ${text}`);

  if (active?.question && value !== undefined) {
    yield { type: 'status', label: t('ai_drafting') };

    active.values[active.question.field] = value;

    yield await review(active);

    return;
  }

  yield { type: 'status', label: t('ai_thinking') };

  const routed = await route({
    message: text,
    history,
    active: active?.module,
  });

  conversation.language = routed.language;

  if (!routed.module) {
    const reply = await respond({
      message: text,
      history,
      language: routed.language,
      currency: await currencyCode().catch(() => undefined),
      draft:
        active?.status === 'ready'
          ? outline(active.module.summary(active.data))
          : undefined,
      canCreateClient: canCreateClients(),
    });

    conversation.messages.push(
      `Assistant: ${[reply.text, ...(reply.points ?? []), reply.closing].filter(Boolean).join(' ')}`
    );

    yield reply;

    return;
  }

  if (!routed.isNew && active?.status === 'ready') {
    yield { type: 'status', label: t('ai_updating') };

    const draft = outline(active.module.summary(active.data));

    const { reply, clear, ...changes } = await editValues(active.module, {
      message: text,
      history,
      values: active.values,
      draft,
      language: routed.language,
    });

    forget(active, clear);

    const event = await review(active, await apply(active, changes));

    if (event.type === 'plan') {
      const answer =
        outline(event.summary) === draft
          ? await translate(english('ai_edit_unchanged'), routed.language)
          : reply;

      if (typeof answer === 'string' && answer) {
        conversation.messages.push(`Assistant: ${answer}`);

        yield { type: 'reply', text: answer };
      }
    }

    yield event;

    return;
  }

  yield { type: 'status', label: t('ai_drafting') };

  const plan =
    routed.isNew || !active ? createPlan(conversation, routed.module) : active;

  const values = await extractValues(plan.module, {
    message: text,
    history,
    values: plan.values,
    question: plan.question,
  });

  const event = await review(plan, await apply(plan, values));
  const replaced = activate(plan);

  if (replaced?.data) {
    yield planEvent(replaced);
  }

  yield event;
}

export async function* updatePlan(
  planId: string,
  field: string,
  value: unknown
): AsyncGenerator<AiEvent> {
  const plan = plans.get(planId);

  const isEditable =
    plan?.status === 'ready' &&
    plan.module
      .summary(plan.data)
      .fields.some((item) => item.key === field && item.input);

  if (!plan || !isEditable) {
    yield { type: 'error', message: t('ai_plan_unavailable') };

    return;
  }

  plan.values[field] = value;

  yield { type: 'status', label: t('ai_updating') };

  yield await review(plan);
}

export async function* confirmPlan(
  planId: string,
  version: number
): AsyncGenerator<AiEvent> {
  const plan = plans.get(planId);

  if (plan?.status !== 'ready') {
    return;
  }

  if (plan.version !== version) {
    yield { type: 'error', message: t('ai_plan_changed') };

    return;
  }

  plan.status = 'confirmed';

  yield planEvent(plan);

  const tasks = plan.module.tasks(plan.data);
  const created: AiCreated[] = [];
  const failed: AiFailure[] = [];

  plan.status = 'executing';

  yield { type: 'progress', planId, done: 0, total: tasks.length };

  for (const task of tasks) {
    try {
      created.push(await task.run());
    } catch (error) {
      failed.push({ label: task.label, message: messageOf(error) });
    }

    yield {
      type: 'progress',
      planId,
      done: created.length + failed.length,
      total: tasks.length,
    };
  }

  plan.status = created.length ? 'done' : 'failed';

  yield planEvent(plan);
  yield { type: 'result', planId, created, failed };
}

export async function* cancelPlan(planId: string): AsyncGenerator<AiEvent> {
  const plan = plans.get(planId);

  if (plan?.status !== 'ready') {
    return;
  }

  plan.status = 'cancelled';

  yield planEvent(plan);
}

export async function* completePlan(
  planId: string,
  record: object
): AsyncGenerator<AiEvent> {
  const plan = plans.get(planId);

  if (!plan?.module.saved) {
    return;
  }

  plan.status = 'done';

  yield planEvent(plan);
  yield {
    type: 'result',
    planId,
    created: [plan.module.saved(plan.data, record)],
    failed: [],
  };
}

export const draftPlan = async (planId: string) => {
  const plan = plans.get(planId);

  if (plan?.status !== 'ready' || !plan.module.draft) {
    return undefined;
  }

  return plan.module.draft(plan.data);
};

export const access = (): AiAccess[] => {
  return isConfigured()
    ? modules.map(({ permission, bitmask }) => ({ permission, bitmask }))
    : [];
};
