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
import { cloneDeep, partition, pick, pickBy } from 'lodash';
import { blankInvitation } from '$app/common/constants/blank-invitation';
import { blankLineItem } from '$app/common/constants/blank-line-item';
import { endpoint, trans } from '$app/common/helpers';
import { extractTextFromHTML } from '$app/common/helpers/html-string';
import { request } from '$app/common/helpers/request';
import { AiField, AiItem } from '$app/common/interfaces/ai';
import { Client } from '$app/common/interfaces/client';
import { Invoice } from '$app/common/interfaces/invoice';
import { Invitation } from '$app/common/interfaces/purchase-order';
import { Task } from '$app/common/interfaces/task';
import { callTool } from '$app/common/queries/ai';
import { isTaskRunning } from '$app/pages/tasks/common/helpers/calculate-entity-state';
import { company, formatDate, money, today } from '../context';
import {
  AiInput,
  day,
  flag,
  id,
  integerFrom,
  line,
  listOf,
  notes,
  numberFrom,
  objectOf,
  oneOf,
  Shape,
  taxes,
} from '../input';
import { FREQUENCIES, indexCall } from '../reads';
import {
  AiRecord,
  clean,
  clientCurrency,
  RECORDS,
  readRecord,
  settingOf,
} from '../records';
import { AiPage } from '../results';
import { calculate } from '../totals';
import {
  AiChangeTool,
  AiPrepared,
  assertCanCreate,
  assertEnabled,
  field,
  invalid,
  settleCreation,
} from './change';

type DocumentType = 'invoice' | 'quote' | 'recurring_invoice';

interface Draft {
  type: DocumentType;
  title: string;
  effect: string;
  risk?: string;
  client: Client;
  data: AiRecord;
  fields: AiField[];
  leftOut?: AiItem[];
  warnings?: string[];
  sourceId?: string;
}

const TAX_INDEXES = [1, 2, 3] as const;
const UNPAID_FEE = '3';
const FEES = ['3', '4', '5'];
const EXPENSE_LINE = '6';

const PERIODS: [number, 'day' | 'month'][] = [
  [1, 'day'],
  [7, 'day'],
  [14, 'day'],
  [28, 'day'],
  [1, 'month'],
  [2, 'month'],
  [3, 'month'],
  [4, 'month'],
  [6, 'month'],
  [12, 'month'],
  [24, 'month'],
  [36, 'month'],
];

const COPIED_LINE_KEYS = [
  'product_key',
  'notes',
  'cost',
  'quantity',
  'discount',
  'type_id',
  ...Object.keys(taxes),
  'product_cost',
  'tax_id',
  'custom_value1',
  'custom_value2',
  'custom_value3',
  'custom_value4',
  'unit_code',
];

const COPIED_KEYS = [
  'client_id',
  'public_notes',
  'private_notes',
  'terms',
  'footer',
  'po_number',
  'discount',
  'is_amount_discount',
  'uses_inclusive_taxes',
  ...Object.keys(taxes),
  'custom_value1',
  'custom_value2',
  'custom_value3',
  'custom_value4',
  'custom_surcharge1',
  'custom_surcharge2',
  'custom_surcharge3',
  'custom_surcharge4',
  'design_id',
  'assigned_user_id',
  'location_id',
];

const CREATED: Record<DocumentType, string> = {
  invoice: 'assistant_created_invoice',
  quote: 'assistant_created_quote',
  recurring_invoice: 'assistant_recurring_done',
};

const LINE_ITEM: Shape = {
  product_key: line,
  notes,
  cost: numberFrom(-1e12),
  quantity: (value) => numberFrom(-1e12)(value) && value !== 0,
  discount: numberFrom(0),
  type_id: oneOf(['1', '2']),
  ...taxes,
};

const DOCUMENT: Shape = {
  client_id: id,
  line_items: listOf(objectOf(LINE_ITEM, ['cost', 'quantity']), 50),
  po_number: line,
  public_notes: notes,
  discount: numberFrom(0),
  is_amount_discount: flag,
};

const SCHEDULE: Shape = {
  frequency: oneOf(FREQUENCIES),
  first_send_date: day,
  count: integerFrom(1, 500),
  due_day: integerFrom(1, 31),
};

const readClient = async (clientId: string) => {
  const client = await readRecord('client', clientId);

  if (client.is_deleted) {
    throw invalid('The client is deleted.');
  }

  return client as Client;
};

const defaultTaxes = (client: Client) => {
  if (client.is_tax_exempt) {
    return {};
  }

  const levels: (AiRecord | undefined)[] = [
    client.settings,
    client.group_settings?.settings,
    company().settings,
  ];

  return Object.assign(
    {},
    ...TAX_INDEXES.slice(0, company().enabled_tax_rates).map((index) => {
      const level = levels.find((settings) => settings?.[`tax_name${index}`]);

      return level ? pick(level, [`tax_name${index}`, `tax_rate${index}`]) : {};
    })
  );
};

const dueDateOf = (client: Client, date: string) => {
  const terms = settingOf(client, 'payment_terms');

  return terms === undefined
    ? undefined
    : dayjs(date).add(Number(terms), 'day').format('YYYY-MM-DD');
};

const isInclusive = (client: Client) => {
  return Boolean(settingOf(client, 'inclusive_taxes'));
};

const toDocument = (client: Client, data: AiRecord): AiRecord => {
  return {
    discount: 0,
    is_amount_discount: false,
    uses_inclusive_taxes: isInclusive(client),
    partial: 0,
    paid_to_date: 0,
    tax_name1: '',
    tax_rate1: 0,
    tax_name2: '',
    tax_rate2: 0,
    tax_name3: '',
    tax_rate3: 0,
    ...data,
    line_items: data.line_items.map((item: AiRecord) => ({
      ...blankLineItem(),
      ...item,
      is_amount_discount: Boolean(data.is_amount_discount),
    })),
  };
};

const toEditor = async (client: Client, data: AiRecord): Promise<Invoice> => {
  const response = await request(
    'GET',
    endpoint('/api/v1/invoices/create'),
    undefined,
    { skipIntercept: true }
  );

  const invited: string[] = data.invitations
    ? data.invitations.map((invitation: Invitation) => {
        return invitation.client_contact_id;
      })
    : client.contacts
        .filter((contact) => contact.send_email)
        .map(({ id }) => id);

  return {
    ...response.data.data,
    ...toDocument(client, data),
    invitations: client.contacts
      .filter((contact) => invited.includes(contact.id))
      .map((contact) => ({
        ...cloneDeep(blankInvitation),
        client_contact_id: contact.id,
        can_sign: contact.can_sign,
      })),
  };
};

const textOf = (html = '') => {
  return clean(extractTextFromHTML(html), 200);
};

const itemOf = (
  item: AiRecord,
  total: number,
  isAmountDiscount: boolean,
  currencyId: string
): AiItem => {
  const description = textOf(item.notes);

  const discount = isAmountDiscount
    ? money(item.discount, currencyId)
    : `${item.discount}%`;

  return {
    label: item.product_key || description || t('item'),
    detail: [
      item.product_key && description,
      `${item.quantity} × ${money(item.cost, currencyId)}`,
      item.discount && `${t('discount')} ${discount}`,
    ]
      .filter(Boolean)
      .join(' · '),
    value: money(total, currencyId),
  };
};

const prepareDocument = ({
  type,
  title,
  effect,
  risk = t('assistant_risk_internal'),
  client,
  fields,
  leftOut = [],
  warnings = [],
  sourceId,
  ...draft
}: Draft): AiPrepared => {
  const data: AiRecord = pickBy(draft.data, (value) => value !== undefined);
  const currencyId = clientCurrency(client);
  const isRecurring = type === 'recurring_invoice';

  const { steps, total, lines } = calculate(
    toDocument(client, data),
    currencyId
  );

  return {
    card: {
      type,
      title: t(title),
      effect: t(effect),
      risk,
      fields,
      items: [
        ...data.line_items.map((item: AiRecord, index: number) =>
          itemOf(item, lines[index], data.is_amount_discount, currencyId)
        ),
        ...leftOut,
      ],
      totals: [
        ...(steps.length > 1 ? steps : []),
        { label: t('total'), amount: total },
      ].map(({ label, amount }, index) =>
        field(`total-${index}`, label, money(amount, currencyId))
      ),
      warnings: [
        ...(company().calculate_taxes ? [t('assistant_taxes_on_save')] : []),
        ...warnings,
      ],
      hasDraft: type === 'invoice',
    },
    call: { tool: RECORDS[type].tool, operation: 'store', data },
    logIds: [sourceId ?? client.id],
    draft: type === 'invoice' ? () => toEditor(client, data) : undefined,
    settle: settleCreation({
      type,
      name: `draft ${type.replace('_', ' ')}`,
      title: CREATED[type],
      total,
      relations: { client },
      note: isRecurring ? (t('assistant_recurring_start') ?? '') : undefined,
      hint: isRecurring
        ? 'Nothing is sent until the user presses Start on it themselves.'
        : undefined,
    }),
  };
};

const clientField = (client: Client, isEditable = false) => {
  return field(
    'client_id',
    t('client'),
    client.display_name,
    isEditable ? { value: client.id, input: 'client' } : {}
  );
};

const dateField = (key: string, label: string, value?: string) => {
  return field(key, t(label), value ? formatDate(value) : '', {
    value: value ?? '',
    input: 'date',
  });
};

const textField = (key: string, value: unknown) => {
  const text = String(value ?? '');

  return field(key, t(key), text, { value: text, input: 'text' });
};

const notesWarning = (client: Client, input: AiInput) => {
  return client.public_notes && input.public_notes
    ? [trans('assistant_client_notes', { client: client.display_name })]
    : [];
};

const assertDiscounts = ({
  discount = 0,
  line_items,
  is_amount_discount,
}: AiInput) => {
  const discounts = [
    discount,
    ...line_items.map((item: AiRecord) => item.discount ?? 0),
  ];

  if (!is_amount_discount && Math.max(...discounts) > 100) {
    throw invalid('A percentage discount is 100 at most.');
  }
};

const documentData = (client: Client, input: AiInput) => {
  assertDiscounts(input);

  return {
    client_id: client.id,
    is_amount_discount: Boolean(input.is_amount_discount),
    ...pick(input, ['po_number', 'public_notes', 'discount']),
    ...defaultTaxes(client),
    line_items: input.line_items.map((item: AiRecord) => ({
      type_id: '1',
      ...item,
    })),
  };
};

const createDocument = (type: 'invoice' | 'quote'): AiChangeTool => {
  const dueKey = type === 'invoice' ? 'due_date' : 'valid_until';

  return {
    shape: { ...DOCUMENT, date: day, [dueKey]: day },
    required: ['client_id', 'line_items'],
    prepare: async (input) => {
      assertCanCreate(type);

      const client = await readClient(input.client_id);
      const date = input.date ?? today();

      const due =
        input[dueKey] ??
        (type === 'invoice' ? dueDateOf(client, date) : undefined);

      if (due && due < date) {
        throw invalid(`${dueKey} is before the date.`);
      }

      return prepareDocument({
        type,
        title: `new_${type}`,
        effect: 'assistant_create_invoice_effect',
        client,
        data: { ...documentData(client, input), date, due_date: due },
        fields: [
          clientField(client, true),
          dateField('date', `${type}_date`, date),
          dateField(dueKey, dueKey, due),
          textField('po_number', input.po_number),
          textField('public_notes', input.public_notes),
        ],
        warnings: notesWarning(client, input),
      });
    },
  };
};

const firstAfter = (date: string, frequency: string) => {
  const [length, unit] = PERIODS[FREQUENCIES.indexOf(frequency)];

  let count = 1;
  let next = dayjs(date).add(length, unit);

  while (next.format('YYYY-MM-DD') < today()) {
    count += 1;
    next = dayjs(date).add(length * count, unit);
  }

  return next.format('YYYY-MM-DD');
};

const existingWarning = async (client: Client) => {
  const { data } = await callTool<AiPage>(
    indexCall('recurring_invoices', {
      client_id: client.id,
      client_status: 'draft,active,paused',
      status: 'active',
    })
  );

  const numbers = data.map(({ number }) => number || t('draft'));
  const warning = trans('assistant_recurring_exists', {
    client: client.display_name,
  });

  return numbers.length ? [`${warning} ${numbers.join(', ')}`] : [];
};

const scheduleOf = (
  { frequency, count, due_day }: AiInput,
  firstDate: string
) => {
  if (firstDate < today()) {
    throw invalid('first_send_date is in the past.');
  }

  return {
    data: {
      frequency_id: String(FREQUENCIES.indexOf(frequency) + 1),
      next_send_date: firstDate,
      remaining_cycles: count ?? -1,
      due_date_days: due_day ? String(due_day) : 'terms',
      auto_bill: 'off',
    },
    fields: [
      field('frequency', t('frequency'), t(`freq_${frequency}`), {
        value: frequency,
        input: 'select',
        options: FREQUENCIES.map((value) => ({
          value,
          label: t(`freq_${value}`),
        })),
      }),
      dateField('first_send_date', 'assistant_recurring_first', firstDate),
      field(
        'count',
        t('remaining_cycles'),
        count ? String(count) : t('endless'),
        { value: String(count ?? ''), input: 'text' }
      ),
      field(
        'due_day',
        t('due_date'),
        due_day
          ? trans('assistant_recurring_due_day', { day: due_day })
          : t('payment_terms'),
        { value: String(due_day ?? ''), input: 'text' }
      ),
    ],
  };
};

const assertNotArchived = (client: Client) => {
  if (client.archived_at) {
    throw invalid(
      'The client is archived, so no invoices would be made. It has to be restored first.'
    );
  }
};

const createRecurring: AiChangeTool = {
  shape: { ...DOCUMENT, ...SCHEDULE },
  required: ['client_id', 'line_items', 'frequency', 'first_send_date'],
  prepare: async (input) => {
    assertCanCreate('recurring_invoice');

    const client = await readClient(input.client_id);

    assertNotArchived(client);

    const schedule = scheduleOf(input, input.first_send_date);

    return prepareDocument({
      type: 'recurring_invoice',
      title: 'new_recurring_invoice',
      effect: 'assistant_recurring_effect',
      client,
      data: { ...documentData(client, input), ...schedule.data },
      fields: [
        clientField(client, true),
        ...schedule.fields,
        textField('po_number', input.po_number),
        textField('public_notes', input.public_notes),
      ],
      warnings: [
        ...notesWarning(client, input),
        ...(await existingWarning(client)),
      ],
    });
  },
};

const copyOf = (invoice: AiRecord, leftOutLines: string[]): AiRecord => {
  const invitations = invoice.invitations.map(
    ({ client_contact_id }: Invitation) => ({ client_contact_id })
  );

  return {
    ...pickBy(
      pick(invoice, COPIED_KEYS),
      (value) => value !== '' && value !== null
    ),
    ...(invitations.length && { invitations }),
    line_items: invoice.line_items
      .filter(({ type_id, is_optional }: AiRecord) => {
        return !leftOutLines.includes(type_id) && !is_optional;
      })
      .map((item: AiRecord) => ({
        ...pickBy(pick(item, COPIED_LINE_KEYS), (value) => value !== null),
        type_id: item.type_id === EXPENSE_LINE ? '1' : item.type_id,
      })),
  };
};

const readSource = async (invoiceId: string) => {
  const invoice = await readRecord('invoice', invoiceId);

  if (invoice.is_deleted) {
    throw invalid('The invoice is deleted.');
  }

  return { invoice, client: await readClient(invoice.client_id) };
};

const sourceFields = (client: Client, label: string, source: string) => {
  return [clientField(client), field('source', t(label), source)];
};

const datedToday = (client: Client) => {
  const due = dueDateOf(client, today());

  return {
    data: { date: today(), due_date: due },
    fields: [
      field('date', t('invoice_date'), formatDate(today())),
      field('due_date', t('due_date'), due ? formatDate(due) : ''),
    ],
  };
};

const cloneInvoice: AiChangeTool = {
  shape: { invoice_id: id },
  required: ['invoice_id'],
  prepare: async ({ invoice_id }) => {
    assertCanCreate('invoice');

    const { invoice, client } = await readSource(invoice_id);
    const dates = datedToday(client);

    return prepareDocument({
      type: 'invoice',
      title: 'assistant_duplicate_invoice',
      effect: 'assistant_clone_invoice_effect',
      client,
      data: { ...copyOf(invoice, [UNPAID_FEE]), ...dates.data },
      fields: [
        ...sourceFields(client, 'invoice', invoice.number || t('draft')),
        ...dates.fields,
      ],
      sourceId: invoice_id,
    });
  },
};

const makeRecurring: AiChangeTool = {
  shape: { invoice_id: id, ...SCHEDULE },
  required: ['invoice_id', 'frequency'],
  prepare: async (input) => {
    assertCanCreate('recurring_invoice');

    const { invoice, client } = await readSource(input.invoice_id);

    assertNotArchived(client);

    const schedule = scheduleOf(
      input,
      input.first_send_date ?? firstAfter(invoice.date, input.frequency)
    );

    return prepareDocument({
      type: 'recurring_invoice',
      title: 'new_recurring_invoice',
      effect: 'assistant_recurring_effect',
      client,
      data: { ...copyOf(invoice, FEES), ...schedule.data },
      fields: [
        ...sourceFields(client, 'invoice', invoice.number || t('draft')),
        ...schedule.fields,
      ],
      warnings: await existingWarning(client),
      sourceId: input.invoice_id,
    });
  },
};

const billedCurrency = (expense: AiRecord) => {
  return expense.invoice_currency_id && expense.foreign_amount > 0
    ? expense.invoice_currency_id
    : expense.currency_id || company().settings.currency_id;
};

const isLeftRunning = (task: AiRecord) => {
  return !task.invoice_id && !task.is_deleted && isTaskRunning(task as Task);
};

const invoiceProject: AiChangeTool = {
  shape: { project_id: id },
  required: ['project_id'],
  prepare: async ({ project_id }) => {
    assertEnabled('project');
    assertCanCreate('invoice');

    const project = await readRecord('project', project_id, {
      include: 'client,tasks,expenses',
    });

    if (project.is_deleted || !project.client_id) {
      throw invalid('The project is deleted or has no client to bill.');
    }

    const client = await readClient(project.client_id);

    const { data: invoice } = await callTool<{ data: AiRecord }>({
      tool: 'projects',
      operation: 'bulk',
      data: { action: 'invoice', ids: [project_id] },
    });

    const foreignIds = project.expenses
      .filter((expense: AiRecord) => {
        return billedCurrency(expense) !== clientCurrency(client);
      })
      .map((expense: AiRecord) => expense.id);

    const [foreign, billed] = partition(
      invoice.line_items as AiRecord[],
      ({ expense_id }) => foreignIds.includes(expense_id)
    );

    const running: AiRecord[] = project.tasks.filter(isLeftRunning);

    if (!billed.length) {
      throw invalid(
        running.length
          ? 'Nothing can be billed while its timers are running: offer to stop them first.'
          : "Nothing to bill: no unbilled task with billable time, and no expense marked to be billed in the client's currency."
      );
    }

    const dates = datedToday(client);

    return prepareDocument({
      type: 'invoice',
      title: 'invoice_project',
      effect: 'assistant_invoice_project_effect',
      risk: trans('assistant_invoice_project_risk', {
        undo: t('assistant_invoice_project_undo'),
      }),
      client,
      data: {
        ...pick(invoice, ['client_id', 'project_id', 'po_number']),
        ...defaultTaxes(client),
        ...dates.data,
        is_amount_discount: false,
        line_items: billed.map((item) =>
          pickBy(
            pick(item, [...COPIED_LINE_KEYS, 'task_id', 'expense_id']),
            (value) => value !== '' && value !== null
          )
        ),
      },
      fields: [
        ...sourceFields(client, 'project', project.name),
        ...dates.fields,
      ],
      leftOut: [
        ...foreign.map((item) => ({
          label: textOf(item.notes) || t('expense'),
          skipped: t('assistant_project_currency') ?? '',
        })),
        ...running.map((task) => ({
          label: RECORDS.task.label(task),
          skipped: t('assistant_task_stop_first') ?? '',
        })),
      ],
      sourceId: project_id,
    });
  },
};

export const DOCUMENT_CHANGES: Record<string, AiChangeTool> = {
  create_invoice: createDocument('invoice'),
  create_quote: createDocument('quote'),
  create_recurring_invoice: createRecurring,
  make_invoice_recurring: makeRecurring,
  clone_invoice: cloneInvoice,
  invoice_project: invoiceProject,
};
