/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { AiQuestion } from '$app/common/interfaces/ai';
import { knownValues, schemaOf } from './fields';
import { generate } from './llm';
import { Module, Values } from './module';
import { modules } from './modules';

const INSTRUCTIONS = [
  'You are the assistant inside Invoice Ninja, an invoicing app.',
  'Fill in the JSON schema from the user message.',
  'Only fill in what the user actually said, use null for everything else and never invent values.',
  'Write any text in the language of the user.',
].join(' ');

interface Input {
  message: string;
  history: string[];
}

const lines = (parts: (string | false | undefined)[]) => {
  return parts.filter(Boolean).join('\n');
};

interface Understanding {
  module?: Module;
  isNew: boolean;
  language: string;
  reply?: string;
}

export const understand = async ({
  message,
  history,
  active,
}: Input & { active?: Module }): Promise<Understanding> => {
  const choices = [
    ...(active ? ['continue'] : []),
    ...modules.map((module) => module.key),
    'none',
  ];

  const data = await generate({
    name: 'module',
    instructions: INSTRUCTIONS,
    prompt: lines([
      'Which task is the message about?',
      active &&
        `- continue: the message answers the last question or changes the unfinished ${active.key}, e.g. "Acme", "make it 5 hours", "not design but consulting", "add PO 99"`,
      ...modules.map((module) => `- ${module.key}: ${module.description}`),
      '- none: anything else, e.g. a question about what you can do',
      active &&
        'A request to create something new starts a new task, even when the unfinished one is the same kind.',
      ...history,
      `Message: ${message}`,
    ]),
    schema: {
      type: 'object',
      properties: {
        module: { type: 'string', enum: choices },
        language: {
          type: 'string',
          description:
            'English name of the language the user writes in, e.g. English or German',
        },
        reply: {
          type: ['string', 'null'],
          description:
            'Only for none, otherwise null: a short answer in that language. You can only do the tasks above, so for anything else say so and suggest one of them',
        },
      },
      required: ['module', 'language', 'reply'],
      additionalProperties: false,
    },
    message,
  });

  const language =
    typeof data.language === 'string' && data.language
      ? data.language
      : 'English';

  if (active && data.module === 'continue') {
    return { module: active, isNew: false, language };
  }

  return {
    module: modules.find((item) => item.key === data.module),
    isNew: true,
    language,
    reply:
      typeof data.reply === 'string' && data.reply ? data.reply : undefined,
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
    instructions: INSTRUCTIONS,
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
