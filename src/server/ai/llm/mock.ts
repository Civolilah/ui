/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { t } from 'i18next';
import { LlmRequest, Provider } from './provider';

const CURRENCY =
  /(?<![a-z])(USD|EUR|GBP|CHF|CAD|AUD|JPY|SEK|NOK|DKK|PLN|CZK|HUF|INR|ZAR|NZD)\b/i;
const SYMBOLS: Record<string, string> = { $: 'USD', '€': 'EUR', '£': 'GBP' };
const MONTHS: Record<string, number> = { last: -1, this: 0, next: 1 };
const CLIENT =
  /\b(?:[Ff]or|[Tt]o|[Cc]lient|[Ii]nvoice|[Bb]ill)\s+(\p{Lu}[\p{L}\d&'.-]*(?:\s+\p{Lu}[\p{L}\d&'.-]*)*)/u;
const ITEM =
  /(\d+(?:[.,]\d+)*)\s*(hours?|hrs?|days?|units?|pieces?)\s+([^,]*?)\s*(?:at|@|for)\s*[$€£]?\s*(\d+(?:[.,]\d+)*)/gi;
const FLAT =
  /[$€£]?\s*(\d+(?:[.,]\d+)*)\s*(?:[A-Z]{3}\s+)?for\s+(?:the\s+)?([^,.]+)/i;
const SPAN = /\bfrom\s+today\b.*?\bnext\s+(\d+)\s+days?/i;
const PERIOD =
  /(\d{1,2})(?:st|nd|rd|th)?\s*(?:to|-|until|till|through)\s*(?:the\s+)?(\d{1,2})(?:st|nd|rd|th)?(?:\s+of)?\s+(last|this|next)\s+month/i;
const TOTAL =
  /\btotal\s+(?:of\s+|is\s+|should\s+be\s+)?[$€£]?\s*(\d+(?:[.,]\d+)*)|[$€£]?(\d+(?:[.,]\d+)*)\s*(?:[A-Z]{3}\s*)?(?:in\s+)?total\b/i;
const REQUEST = /^\s*(?:please\s+)?(?:create|make|new|invoice|bill)\b/i;
const ANOTHER = /\b(?:new|another)\b/i;
const APPROVAL =
  /^(?:\s*(?:ok(?:ay)?|yes|sure|perfect|great|thanks|thank you|looks good|go ahead|confirm|create (?:it|the invoice))[\s,.!]*)+$/i;
const SYNONYMS: Record<string, string[]> = { invoice: ['invoice', 'bill'] };

const amount = (value: string) => {
  const cents = value.match(/[.,](\d{1,2})$/);
  const whole = cents ? value.slice(0, cents.index) : value;

  return Number(`${whole.replace(/[.,]/g, '')}.${cents?.[1] ?? 0}`);
};

const capitalize = (value: string) => {
  return value.charAt(0).toUpperCase() + value.slice(1);
};

const items = (message: string) => {
  const quantified = [...message.matchAll(ITEM)].map((match) => ({
    description: match[3].trim()
      ? capitalize(`${match[2]} ${match[3].trim()}`)
      : null,
    cost: amount(match[4]),
    quantity: amount(match[1]),
  }));

  const flat = message.match(FLAT);

  if (quantified.length || !flat) {
    return quantified;
  }

  return [
    {
      description: capitalize(flat[2].trim()),
      cost: amount(flat[1]),
      quantity: null,
    },
  ];
};

const period = (message: string, group: number) => {
  const match = message.match(PERIOD);
  const span = message.match(SPAN);

  if (span) {
    return { days_from_today: group === 1 ? 0 : Number(span[1]) };
  }

  return match
    ? {
        day: Number(match[group]),
        months_from_today: MONTHS[match[3].toLowerCase()],
      }
    : null;
};

const dueDate = (message: string) => {
  const days = message.match(/\bdue\s+in\s+(\d+)\s+days?/i);
  const day = message.match(
    /\bdue\s+(?:on\s+)?(?:the\s+)?(\d{1,2})(?:st|nd|rd|th)/i
  );

  if (days) {
    return { days_from_today: Number(days[1]) };
  }

  return day ? { day: Number(day[1]) } : null;
};

const date = (message: string) => {
  const match = message.match(
    /\bdated\s+(?:the\s+)?(\d{1,2})(?:st|nd|rd|th)?(?:\s+of\s+(last|this|next)\s+month)?/i
  );

  return match
    ? {
        day: Number(match[1]),
        months_from_today: MONTHS[match[2]?.toLowerCase()] ?? null,
      }
    : null;
};

const currency = (message: string) => {
  const code = message.match(CURRENCY)?.[1];
  const symbol = message.match(/[$€£]/)?.[0];

  return code?.toUpperCase() ?? (symbol ? SYMBOLS[symbol] : null);
};

const rules: Record<string, (message: string) => unknown> = {
  client: (message) => {
    return message.match(CLIENT)?.[1].replace(/\.$/, '') ?? null;
  },
  items,
  currency,
  date,
  due_date: dueDate,
  period_start: (message) => {
    return period(message, 1);
  },
  period_end: (message) => {
    return period(message, 2);
  },
  po_number: (message) => {
    return (
      message.match(
        /\bPO\b(?:\s+number|\s+no\.?|\s*#)?\s*:?\s*(?!number\b)([A-Z0-9][\w-]*)/i
      )?.[1] ?? null
    );
  },
  public_notes: (message) => {
    return message.match(/\bnotes?:\s*(.+)$/i)?.[1].trim() ?? null;
  },
};

const mentions = (key: string, text: string) => {
  return key
    .split(/[._]/)
    .filter((word) => word !== 'create')
    .every((word) => {
      return (SYNONYMS[word] ?? [word]).some((synonym) => {
        return text.includes(synonym);
      });
    });
};

const choose = (choices: (string | null)[], message: string) => {
  const text = message.toLowerCase();

  const module = choices.find((choice) => {
    return choice?.includes('.') && mentions(choice, text);
  });

  if (/\?\s*$/.test(message) && !/\b(?:create|make|bill)\b/i.test(message)) {
    return 'chat';
  }

  if (choices.includes('continue') && APPROVAL.test(message)) {
    return 'chat';
  }

  const isNew =
    module &&
    REQUEST.test(message) &&
    (CLIENT.test(message) || items(message).length || ANOTHER.test(message));

  if (choices.includes('continue') && !isNew) {
    return 'continue';
  }

  return module ?? 'chat';
};

const route = ({ schema, message }: LlmRequest) => {
  return {
    task: choose(schema.properties?.task.enum ?? [], message),
    language: 'English',
  };
};

const reply = () => {
  return {
    text: t('ai_welcome_help'),
    points: [],
    closing: '',
    suggestions: [],
  };
};

const extractValues = ({ schema, message, question }: LlmRequest) => {
  return Object.fromEntries(
    Object.entries(schema.properties ?? {}).map(([key, property]) => {
      const value = rules[key]?.(message) ?? null;
      const answer =
        key === question && property.type.includes('string')
          ? message.trim()
          : null;

      return [key, value ?? answer];
    })
  );
};

const editValues = (request: LlmRequest) => {
  const values = extractValues(request);
  const match = request.message.match(TOTAL);
  const total = match?.[1] ?? match?.[2];
  const known = request.values?.items;

  if (
    !total ||
    !Array.isArray(known) ||
    known.length !== 1 ||
    (Array.isArray(values.items) && values.items.length)
  ) {
    return values;
  }

  return {
    ...values,
    items: [{ ...known[0], cost: null, amount: amount(total) }],
  };
};

const handlers: Record<
  string,
  (request: LlmRequest) => Record<string, unknown>
> = {
  route,
  reply,
  values: extractValues,
  edit: editValues,
  text: ({ message }) => {
    return { text: message };
  },
};

export const mock: Provider = {
  name: 'mock',
  model: 'rules',
  generate: async (request) => {
    return {
      data: handlers[request.name](request),
      inputTokens: 0,
      outputTokens: 0,
    };
  },
};
