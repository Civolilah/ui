/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { evaluate } from './evaluate';

const history = [
  'User: create me an invoice for 7 days from today, 7hrs charged 25USD per hour',
  'Assistant: Which client is this invoice for?',
  'User: Abedin Test',
];

const draft = {
  values: {
    items: [{ description: null, cost: 25, quantity: 7, amount: null }],
    period_start: '2026-12-01',
    period_end: '2026-12-08',
    currency: 'USD',
  },
  text: [
    'Client: Abedin Test',
    'Invoice Date: Dec 1, 2026',
    'Due Date: Dec 6, 2026',
    'Currency: USD',
    'Item 1: Dec 1, 2026 - Dec 8, 2026, 7 × $ 25.00 = $ 175.00',
    'Tax: $ 18.75',
    'Total: $ 175.00',
  ].join('\n'),
};

const totalDraft = {
  values: {
    ...draft.values,
    items: [{ description: null, cost: null, quantity: 7, amount: 25 }],
  },
  text: [
    'Client: Abedin Test',
    'Invoice Date: Dec 1, 2026',
    'Due Date: Dec 6, 2026',
    'Currency: USD',
    'Item 1: Dec 1, 2026 - Dec 8, 2026, 7 × $ 3.57 = $ 25.00',
    'Tax: $ 2.68',
    'Total: $ 25.00',
  ].join('\n'),
};

const poDraft = {
  values: { ...draft.values, po_number: '4471' },
  text: [
    'Client: Abedin Test',
    'Invoice Date: Dec 1, 2026',
    'Due Date: Dec 6, 2026',
    'PO Number: 4471',
    'Currency: USD',
    'Item 1: Dec 1, 2026 - Dec 8, 2026, 7 × $ 25.00 = $ 175.00',
    'Tax: $ 18.75',
    'Total: $ 175.00',
  ].join('\n'),
};

await evaluate([
  {
    text: 'Create an invoice for the 25th to the 26th of this month, 6 hours worked at 25 USD per hour',
    module: 'invoice.create',
    values: {
      client: null,
      currency: 'USD',
      items: [{ cost: 25, quantity: 6 }],
      period_start: { day: 25 },
      period_end: { day: 26 },
    },
  },
  {
    text: 'Invoice Acme Corp for 10 hours of web development at 80 EUR per hour',
    module: 'invoice.create',
    values: {
      client: 'Acme Corp',
      currency: 'EUR',
      items: [{ description: 'web development', cost: 80, quantity: 10 }],
    },
  },
  {
    text: 'Bill Globex 1500 for the website redesign, PO number 4471',
    module: 'invoice.create',
    values: {
      client: 'Globex',
      items: [{ description: 'website redesign', cost: 1500 }],
      po_number: '4471',
    },
  },
  {
    text: 'Create an invoice for Initech: 3 days of consulting at 600 per day, due in 14 days',
    module: 'invoice.create',
    values: {
      client: 'Initech',
      items: [{ description: 'consulting', cost: 600, quantity: 3 }],
      due_date: { days_from_today: 14 },
    },
  },
  {
    text: 'New invoice for Wayne Enterprises, 2 hours of design at 50 and 4 hours of development at 75',
    module: 'invoice.create',
    values: {
      client: 'Wayne Enterprises',
      items: [
        { description: 'design', cost: 50, quantity: 2 },
        { description: 'development', cost: 75, quantity: 4 },
      ],
    },
  },
  {
    text: 'Create an invoice for Stark Industries for 12 hours at 45 GBP, note: Thank you for your business',
    module: 'invoice.create',
    values: {
      client: 'Stark Industries',
      currency: 'GBP',
      items: [{ cost: 45, quantity: 12 }],
      public_notes: 'Thank you for your business',
    },
  },
  {
    text: 'Make an invoice for Umbrella Corp dated the 1st of next month, 8 hours of support at 30 per hour',
    module: 'invoice.create',
    values: {
      client: 'Umbrella Corp',
      date: { day: 1, months_from_today: 1 },
      items: [{ description: 'support', cost: 30, quantity: 8 }],
    },
  },
  {
    text: 'Erstelle eine Rechnung für Müller GmbH: 5 Stunden Beratung zu je 90 EUR',
    module: 'invoice.create',
    skipOnMock: true,
    values: {
      client: 'Müller GmbH',
      currency: 'EUR',
      items: [{ description: 'Beratung', cost: 90, quantity: 5 }],
    },
  },
  {
    text: 'I need an invoice: 4 units of hosting at 19.99 EUR',
    module: 'invoice.create',
    values: {
      client: null,
      currency: 'EUR',
      items: [{ description: 'hosting', cost: 19.99, quantity: 4 }],
    },
  },
  {
    text: 'create me an invoice from today and next 7 days, bill me 7hr for 25USD per hour',
    module: 'invoice.create',
    values: {
      client: null,
      currency: 'USD',
      items: [{ cost: 25, quantity: 7 }],
    },
  },
  {
    text: 'not for design but building house',
    module: 'continue',
    active: 'invoice.create',
    history: [
      'User: create an invoice for test client, 6 hours of design at 25 per hour',
    ],
  },
  {
    text: 'Create an invoice for Globex: 2 hours of support at 40',
    module: 'invoice.create',
    active: 'invoice.create',
    history: [
      'User: create an invoice for test client, 6 hours of design at 25 per hour',
    ],
  },
  {
    text: 'sorry in total 25USD should be',
    module: 'continue',
    active: 'invoice.create',
    history,
    draft,
    values: { items: [{ cost: null, quantity: 7, amount: 25 }] },
  },
  {
    text: 'total of 25USD not 25 USD per hour',
    module: 'continue',
    active: 'invoice.create',
    history,
    draft,
    values: { items: [{ cost: null, quantity: 7, amount: 25 }] },
  },
  {
    text: 'sorry 25USD in total',
    module: 'continue',
    active: 'invoice.create',
    history,
    draft,
    values: { items: [{ cost: null, quantity: 7, amount: 25 }] },
  },
  {
    text: 'make it 5 hours',
    module: 'continue',
    active: 'invoice.create',
    history,
    draft,
    skipOnMock: true,
    values: { items: [{ cost: 25, quantity: 5, amount: null }] },
  },
  {
    text: 'add 2 hours of design at 50',
    module: 'continue',
    active: 'invoice.create',
    history,
    draft,
    skipOnMock: true,
    values: {
      items: [
        { cost: 25, quantity: 7, amount: null },
        { description: 'design', cost: 50, quantity: 2, amount: null },
      ],
    },
  },
  {
    text: 'actually charge 30 per hour',
    module: 'continue',
    active: 'invoice.create',
    history,
    draft: totalDraft,
    skipOnMock: true,
    values: { items: [{ cost: 30, quantity: 7, amount: null }] },
  },
  {
    text: 'due in 30 days',
    module: 'continue',
    active: 'invoice.create',
    history,
    draft,
    values: { due_date: { days_from_today: 30 } },
  },
  {
    text: 'Make the invoice due in 30 days',
    module: 'continue',
    active: 'invoice.create',
    history,
    draft,
    values: { due_date: { days_from_today: 30 } },
  },
  {
    text: 'remove the PO number',
    module: 'continue',
    active: 'invoice.create',
    history,
    draft: poDraft,
    skipOnMock: true,
    values: { clear: ['po_number'] },
  },
  {
    text: 'looks good, create it',
    module: null,
    active: 'invoice.create',
    history,
  },
  {
    text: 'Create the invoice',
    module: null,
    active: 'invoice.create',
    history,
  },
  {
    text: 'what you can help about?',
    module: null,
  },
  {
    text: 'Can you edit an invoice?',
    module: null,
  },
  {
    text: 'Možeš li urediti postojeću fakturu?',
    module: null,
    skipOnMock: true,
  },
  {
    text: "What's the weather like tomorrow?",
    module: null,
  },
  {
    text: 'How do I connect Stripe?',
    module: null,
  },
]);
