/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { AiQuestion, AiReply, AiSummary } from '$app/common/interfaces/ai';
import { knownValues, schemaOf } from './fields';
import { generate } from './llm';
import { Module, Values } from './module';
import { modules } from './modules';

const ASSISTANT =
  'You are the AI assistant inside Invoice Ninja, an invoicing app.';

const EXTRACT = [
  ASSISTANT,
  'Fill in the JSON schema from the user message.',
  'Only fill in what the user actually said, use null for everything else and never invent values.',
  'Write any text in the language of the user.',
].join(' ');

const EDIT = [
  ASSISTANT,
  'The user wants to change the draft you prepared.',
  'Fill in the JSON schema with only what the user wants to change, use null for everything else and never invent values.',
  'When the user adds, removes or changes items, return the complete new list of items and keep the items they did not mention exactly as they are in Known values.',
  'When the user wants something removed from the draft, add its field to clear.',
  'Write any text in the language of the user.',
].join(' ');

const REPLY = [
  `${ASSISTANT} You chat with the user in a panel next to the app.`,
  'What you can do:',
  ...modules.map((module) => `- ${module.help}`),
  '- You only ask for what you cannot work out yourself, which is the client.',
  '- You always prepare a draft first and nothing is created until the user clicks Confirm. The user can change the draft by telling you, e.g. "make it 5 hours" or "due in 30 days", with the pencil on the draft, or in the full editor with Open in editor.',
  'Everything else in the app, like editing, sending or deleting existing invoices, payments, quotes, recurring invoices, expenses, reports and settings, is not possible from the chat yet.',
  'Only answer from what is written here. Do not explain how to do things in the app, describe its screens or menus, or write anything for the user, like an email.',
  'How to write:',
  '- Sound like a friendly, capable colleague: natural, warm and to the point. No filler like "Certainly!" or "Great question", do not mention being an AI and do not repeat the question.',
  '- When the user asks for something you cannot do, say so plainly in the first sentence, then offer what you can do. Otherwise lead with what you can do and do not list what you cannot do.',
  '- When a draft is waiting for review, never offer to prepare it again and only suggest changes to that draft. If the user seems happy with it, tell them to click **Confirm** on the draft.',
  '- text: one or two short sentences. points: up to 3 short list items that each start with a bold label, only when you list what you can do or steps, otherwise empty. closing: one short sentence after the list, otherwise empty.',
  '- Use **bold** for the few words that matter most, no other Markdown.',
  '- suggestions: up to 3 short requests the user could send next, written the way the user would type them, only for things you can do, with realistic work and amounts and no client names. Empty for small talk like thanks.',
  '- Write everything in the language given below.',
  'For example, "What can you do?" in English could get:',
  'text: "I turn a quick description into a ready-to-review **invoice**. Just tell me who to bill and for what."',
  'points: "**Hours or fixed prices**: 7 hours at 25 USD, or 1,200 USD for a website", "**All the details**: several lines, a service period, the due date, a PO number and a note", "**Easy changes**: just tell me, like "make it 5 hours" or "due in 30 days""',
  'closing: "You always see a draft first, and nothing is created until you click **Confirm**."',
].join('\n');

interface Input {
  message: string;
  history: string[];
}

const lines = (parts: (string | false | undefined)[]) => {
  return parts.filter(Boolean).join('\n');
};

interface Route {
  module?: Module;
  isNew: boolean;
  language: string;
}

const strings = (value: unknown, count: number) => {
  return [
    ...new Set(
      (Array.isArray(value) ? value : [])
        .map((item) => (typeof item === 'string' ? item.trim() : ''))
        .filter(Boolean)
    ),
  ].slice(0, count);
};

export const route = async ({
  message,
  history,
  active,
}: Input & { active?: Module }): Promise<Route> => {
  const tasks = [
    ...(active ? ['continue'] : []),
    ...modules.map((module) => module.key),
    'chat',
  ];

  const data = await generate({
    name: 'route',
    instructions: `${ASSISTANT} Decide which task the latest message is about and which language it is written in.`,
    prompt: lines([
      'Tasks:',
      active &&
        '- continue: the message answers your last question or changes the draft that is being prepared, e.g. "Acme", "make it 5 hours", "25 USD in total, not per hour", "not design but consulting", "add PO 99", "make the invoice due in 30 days", "remove the PO number", "remove the second line"',
      ...modules.map((module) => `- ${module.key}: ${module.description}`),
      '- chat: anything else, e.g. questions about what you can do or how something works, greetings, thanks and requests you cannot handle',
      active &&
        'Approving the draft or asking to finish it, e.g. "looks good", "create it", "go ahead" or "create the invoice", is chat.',
      active &&
        'A request for something new with its own details, like another client or other work, starts a new task, even when a draft of the same kind is being prepared.',
      ...history,
      `Message: ${message}`,
    ]),
    schema: {
      type: 'object',
      properties: {
        task: { type: 'string', enum: tasks },
        language: {
          type: 'string',
          description:
            'English name of the language the user writes in, e.g. English or German',
        },
      },
      required: ['task', 'language'],
      additionalProperties: false,
    },
    message,
  });

  const language =
    typeof data.language === 'string' && data.language
      ? data.language
      : 'English';

  if (active && data.task === 'continue') {
    return { module: active, isNew: false, language };
  }

  return {
    module: modules.find((module) => module.key === data.task),
    isNew: true,
    language,
  };
};

export const respond = async ({
  message,
  history,
  language,
  currency,
  draft,
  canCreateClient,
}: Input & {
  language: string;
  currency?: string;
  draft?: string;
  canCreateClient?: boolean;
}): Promise<AiReply> => {
  const data = await generate({
    name: 'reply',
    instructions: REPLY,
    prompt: lines([
      `Language: ${language}`,
      currency && `Company currency: ${currency}`,
      canCreateClient &&
        'The user can also add a new client right from the chat.',
      draft && `Draft waiting for review:\n${draft}`,
      ...history,
      `Message: ${message}`,
    ]),
    schema: {
      type: 'object',
      properties: {
        text: { type: 'string' },
        points: { type: 'array', items: { type: 'string' } },
        closing: { type: 'string' },
        suggestions: { type: 'array', items: { type: 'string' } },
      },
      required: ['text', 'points', 'closing', 'suggestions'],
      additionalProperties: false,
    },
    message,
  });

  return {
    type: 'reply',
    text: typeof data.text === 'string' ? data.text : '',
    points: strings(data.points, 4),
    closing: typeof data.closing === 'string' ? data.closing : '',
    suggestions: strings(data.suggestions, 3),
  };
};

export const translate = async (text: string, language: string) => {
  if (/^english/i.test(language)) {
    return text;
  }

  try {
    const data = await generate({
      name: 'text',
      instructions:
        'Translate the text into the given language. Keep names, numbers and quoted values as they are.',
      prompt: lines([`Language: ${language}`, `Text: ${text}`]),
      schema: {
        type: 'object',
        properties: { text: { type: 'string' } },
        required: ['text'],
        additionalProperties: false,
      },
      message: text,
    });

    return typeof data.text === 'string' && data.text ? data.text : text;
  } catch {
    return text;
  }
};

export const outline = ({ fields, items = [], totals = [] }: AiSummary) => {
  return lines([
    ...fields
      .filter((field) => field.text)
      .map((field) => `${field.label}: ${field.text}`),
    ...items.map(
      (item, index) =>
        `Item ${index + 1}: ${item.label}, ${item.detail} = ${item.value}`
    ),
    ...totals.map((total) => `${total.label}: ${total.text}`),
  ]);
};

export const extractValues = async (
  module: Module,
  {
    message,
    history,
    values = {},
    question,
  }: Input & { values?: Values; question?: AiQuestion }
) => {
  return generate({
    name: 'values',
    instructions: EXTRACT,
    prompt: lines([
      `Task: ${module.description}`,
      `Known values: ${JSON.stringify(knownValues(module.fields, values))}`,
      question && `Question: ${question.text}`,
      ...history,
      `Message: ${message}`,
    ]),
    schema: schemaOf(module.fields),
    message,
    question: question?.field,
  });
};

export const editValues = async (
  module: Module,
  {
    message,
    history,
    values,
    draft,
    language,
  }: Input & { values: Values; draft: string; language: string }
) => {
  const schema = schemaOf(module.fields);

  return generate({
    name: 'edit',
    instructions: EDIT,
    prompt: lines([
      `Task: ${module.description}`,
      'Draft:',
      draft,
      `Known values: ${JSON.stringify(knownValues(module.fields, values))}`,
      `Language: ${language}`,
      ...history,
      `Message: ${message}`,
    ]),
    schema: {
      ...schema,
      properties: {
        ...schema.properties,
        clear: {
          type: 'array',
          description:
            'Fields the user wants removed from the draft, e.g. po_number for "remove the PO number"',
          items: {
            type: 'string',
            enum: module.fields
              .filter((field) => !field.required)
              .map((field) => field.key),
          },
        },
        reply: {
          type: ['string', 'null'],
          description:
            'One short sentence that tells the user what you changed, or what you could not change because the draft has no place for it',
        },
      },
      required: [...(schema.required ?? []), 'clear', 'reply'],
    },
    message,
    values,
  });
};
