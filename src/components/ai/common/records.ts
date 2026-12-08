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
import { mapValues, pick, pickBy, round } from 'lodash';
import invoiceStatus from '$app/common/constants/invoice-status';
import paymentStatus from '$app/common/constants/payment-status';
import quoteStatus from '$app/common/constants/quote-status';
import recurringStatus from '$app/common/constants/reccuring-invoice';
import frequencies from '$app/common/constants/recurring-invoices-frequency';
import { trans } from '$app/common/helpers';
import { extractTextFromHTML } from '$app/common/helpers/html-string';
import { AiRecordType, AiRow } from '$app/common/interfaces/ai';
import { Client } from '$app/common/interfaces/client';
import { Invoice } from '$app/common/interfaces/invoice';
import { Task } from '$app/common/interfaces/task';
import { callTool } from '$app/common/queries/ai';
import { daysLate } from '$app/pages/dashboard/helpers/needs-attention';
import { isTaskRunning } from '$app/pages/tasks/common/helpers/calculate-entity-state';
import {
  formatHoursMinutes,
  parseTimeLog,
} from '$app/pages/tasks/common/helpers/calculate-time';
import {
  company,
  currencyOf,
  formatDate,
  money,
  today,
  userId,
} from './context';

export type AiRecord = Record<string, any>;

interface RecordType {
  tool: string;
  include?: string;
  fields: string[];
  facts?: (record: AiRecord) => object;
  label: (record: AiRecord) => string;
  status?: (record: AiRecord) => string;
  detail?: (record: AiRecord) => string | undefined;
  amount?: (record: AiRecord) => number;
  sums?: (record: AiRecord) => Record<string, number>;
  counts?: (record: AiRecord, records: AiRecord[]) => boolean;
}

const PARALLEL_READS = 4;
const OVERVIEW_PAGES: AiRecordType[] = ['client', 'vendor', 'project'];

const FREQUENCIES = mapValues(frequencies as Record<string, string>, (key) => {
  return key.replace('freq_', '');
});

export const labels = new Map<string, string>();

export const clean = (value: unknown, maximum = 100) => {
  const text = String(value ?? '')
    .replace(/[\p{C}\s]+/gu, ' ')
    .trim();

  return text.length > maximum ? `${text.slice(0, maximum)}…` : text;
};

const cleanNotes = (value: string) => {
  return value.replace(/[^\P{C}\n]/gu, '').slice(0, 2000);
};

export const factsOf = (record: AiRecord, fields: string[]) => {
  const facts = mapValues(pick(record, fields), (value, key) => {
    if (typeof value !== 'string') {
      return value;
    }

    return key === 'notes' ? cleanNotes(value) : clean(value);
  });

  return pickBy(facts, (value) => value || value === 0);
};

export const settingOf = (client: Client | undefined, key: string) => {
  const levels: (AiRecord | undefined)[] = [
    client?.settings,
    client?.group_settings?.settings,
    company().settings,
  ];

  return levels
    .map((settings) => settings?.[key])
    .find((value) => value !== undefined && value !== null && value !== '');
};

export const clientCurrency = (client?: Client): string => {
  return settingOf(client, 'currency_id');
};

export const currencyIdOf = (type: AiRecordType, record: AiRecord): string => {
  if (type === 'client') {
    return clientCurrency(record as Client);
  }

  return record.currency_id || type === 'expense' || type === 'product'
    ? record.currency_id || company().settings.currency_id
    : clientCurrency(record.client);
};

const clientFacts = ({ client }: AiRecord) => {
  return client
    ? {
        client_name: clean(client.display_name),
        currency_id: clientCurrency(client),
      }
    : {};
};

const statusOf = (statuses: object, id: string) => {
  return (statuses as Record<string, string>)[id] ?? '';
};

const invoiceDetail = (record: AiRecord) => {
  const late = daysLate(record as Invoice, dayjs(today()));

  if (['2', '3'].includes(record.status_id) && late) {
    return trans('days_late', { count: late });
  }

  return ['2', '3'].includes(record.status_id) && record.due_date
    ? `${t('due_date')} ${formatDate(record.due_date)}`
    : t(statusOf(invoiceStatus, record.status_id));
};

const isExpired = ({ status_id, due_date }: AiRecord) => {
  return status_id === '2' && Boolean(due_date) && due_date < today();
};

const quoteStatusOf = (record: AiRecord) => {
  if (record.status_id === '5') {
    return 'rejected';
  }

  return isExpired(record)
    ? 'expired'
    : statusOf(quoteStatus, record.status_id);
};

const recurringStatusOf = ({ status_id, remaining_cycles }: AiRecord) => {
  return remaining_cycles === 0
    ? 'completed'
    : statusOf(recurringStatus, status_id);
};

export const expenseTotal = (expense: AiRecord) => {
  if (expense.uses_inclusive_taxes) {
    return expense.amount;
  }

  const precision = currencyOf(expense.currency_id)?.precision ?? 2;

  return [1, 2, 3].reduce((total, index) => {
    return (
      total +
      (expense.calculate_tax_by_amount
        ? (expense[`tax_amount${index}`] ?? 0)
        : round(
            (expense.amount * (expense[`tax_rate${index}`] ?? 0)) / 100,
            precision
          ))
    );
  }, expense.amount);
};

export const workedSeconds = (task: AiRecord) => {
  return parseTimeLog(task.time_log).reduce((total, [start, end]) => {
    return total + Math.max((end || dayjs().unix()) - start, 0);
  }, 0);
};

const taskStatusOf = (task: AiRecord) => {
  if (task.invoice_id) {
    return 'invoiced';
  }

  return isTaskRunning(task as Task) ? 'running' : 'logged';
};

export const RECORDS: Record<AiRecordType, RecordType> = {
  invoice: {
    tool: 'invoices',
    include: 'client.group_settings',
    fields: [
      'id',
      'number',
      'client_id',
      'status_id',
      'date',
      'due_date',
      'partial',
      'partial_due_date',
      'amount',
      'balance',
      'paid_to_date',
      'po_number',
      'archived_at',
      'is_deleted',
    ],
    facts: clientFacts,
    label: ({ number }) => number || t('draft'),
    status: ({ status_id }) => statusOf(invoiceStatus, status_id),
    detail: invoiceDetail,
    amount: ({ status_id, amount, balance }) => {
      return ['2', '3'].includes(status_id) ? balance : amount;
    },
    sums: ({ amount, balance }) => ({ amount, balance }),
    counts: ({ status_id }, records) => {
      return status_id === '1'
        ? records.every((record) => record.status_id === '1')
        : !['5', '6'].includes(status_id);
    },
  },
  quote: {
    tool: 'quotes',
    include: 'client.group_settings',
    fields: [
      'id',
      'number',
      'client_id',
      'date',
      'amount',
      'po_number',
      'invoice_id',
      'archived_at',
      'is_deleted',
    ],
    facts: (record) => ({
      ...clientFacts(record),
      status: quoteStatusOf(record),
      valid_until: record.due_date,
    }),
    label: ({ number }) => number || t('draft'),
    status: quoteStatusOf,
    detail: (record) => t(quoteStatusOf(record)),
    amount: ({ amount }) => amount,
    sums: ({ amount }) => ({ amount }),
    counts: (record, records) => {
      const status = quoteStatusOf(record);

      return (
        ['sent', 'approved', 'converted'].includes(status) ||
        records.every((item) => quoteStatusOf(item) === status)
      );
    },
  },
  recurring_invoice: {
    tool: 'recurring_invoices',
    include: 'client.group_settings',
    fields: [
      'id',
      'number',
      'client_id',
      'amount',
      'last_sent_date',
      'archived_at',
      'is_deleted',
    ],
    facts: (record) => {
      const status = recurringStatusOf(record);

      return {
        ...clientFacts(record),
        status,
        frequency: FREQUENCIES[record.frequency_id],
        ...(status === 'active' && { next_send_date: record.next_send_date }),
        ...(status === 'draft' && { first_send_date: record.next_send_date }),
        invoices_left:
          record.remaining_cycles < 0 ? 'no end' : record.remaining_cycles,
        auto_bill:
          record.auto_bill === 'always' ||
          (record.auto_bill !== 'off' && record.auto_bill_enabled)
            ? 'on'
            : 'off',
      };
    },
    label: ({ number }) => number || t('draft'),
    status: recurringStatusOf,
    detail: (record) => {
      return [
        t(`freq_${FREQUENCIES[record.frequency_id]}`),
        t(recurringStatusOf(record)),
      ].join(' · ');
    },
    amount: ({ amount }) => amount,
  },
  client: {
    tool: 'clients',
    include: 'group_settings',
    fields: [
      'id',
      'name',
      'number',
      'balance',
      'paid_to_date',
      'credit_balance',
      'archived_at',
      'is_deleted',
    ],
    facts: (record) => ({
      name: clean(record.display_name),
      currency_id: clientCurrency(record as Client),
    }),
    label: ({ display_name }) => display_name,
    detail: ({ number }) => number,
    amount: ({ balance }) => balance,
    sums: ({ balance }) => ({ balance }),
  },
  payment: {
    tool: 'payments',
    include: 'client.group_settings',
    fields: [
      'id',
      'number',
      'client_id',
      'date',
      'amount',
      'refunded',
      'applied',
      'currency_id',
      'archived_at',
      'is_deleted',
    ],
    facts: (record) => ({
      ...clientFacts(record),
      currency_id: currencyIdOf('payment', record),
      status: statusOf(paymentStatus, record.status_id),
      invoice_ids: (record.paymentables ?? [])
        .map(({ invoice_id }: AiRecord) => invoice_id)
        .filter(Boolean),
    }),
    label: ({ number }) => number || t('payment'),
    status: ({ status_id }) => statusOf(paymentStatus, status_id),
    detail: ({ date }) => formatDate(date),
    amount: ({ amount, refunded }) => amount - refunded,
    sums: ({ amount, refunded }) => ({ net: amount - refunded }),
    counts: ({ status_id }) => ['4', '5', '6'].includes(status_id),
  },
  product: {
    tool: 'products',
    fields: [
      'id',
      'product_key',
      'notes',
      'price',
      'tax_name1',
      'tax_rate1',
      'tax_name2',
      'tax_rate2',
      'tax_name3',
      'tax_rate3',
      'archived_at',
    ],
    label: ({ product_key }) => product_key,
    detail: ({ notes }) => clean(extractTextFromHTML(notes ?? ''), 60),
    amount: ({ price }) => price,
  },
  vendor: {
    tool: 'vendors',
    fields: [
      'id',
      'name',
      'number',
      'currency_id',
      'archived_at',
      'is_deleted',
    ],
    label: ({ name }) => name,
    detail: ({ number }) => number,
  },
  expense: {
    tool: 'expenses',
    include: 'client,vendor,category',
    fields: [
      'id',
      'number',
      'date',
      'amount',
      'currency_id',
      'vendor_id',
      'category_id',
      'client_id',
      'project_id',
      'invoice_id',
      'should_be_invoiced',
      'payment_date',
      'archived_at',
    ],
    facts: (record) => ({
      client_name: clean(record.client?.display_name),
      vendor_name: clean(record.vendor?.name),
      category_name: clean(record.category?.name),
      total: expenseTotal(record),
    }),
    label: ({ number }) => number || t('expense'),
    detail: ({ date, category }) => {
      return [formatDate(date), category?.name].filter(Boolean).join(' · ');
    },
    amount: expenseTotal,
    sums: (record) => ({ total: expenseTotal(record) }),
  },
  project: {
    tool: 'projects',
    include: 'client',
    fields: ['id', 'name', 'number', 'client_id', 'due_date', 'archived_at'],
    facts: ({ client }) => ({ client_name: clean(client?.display_name) }),
    label: ({ name }) => name,
    detail: ({ number }) => number,
  },
  task: {
    tool: 'tasks',
    include: 'client,status',
    fields: [
      'id',
      'number',
      'client_id',
      'project_id',
      'rate',
      'due_date',
      'archived_at',
    ],
    facts: (record) => ({
      client_name: clean(record.client?.display_name),
      project_name: clean(record.project?.name),
      description: clean(extractTextFromHTML(record.description ?? ''), 200),
      status: clean(record.status?.name),
      time: formatHoursMinutes(workedSeconds(record)),
      running: isTaskRunning(record as Task),
      billed: Boolean(record.invoice_id),
      mine: (record.assigned_user_id || record.user_id) === userId(),
    }),
    label: ({ number, description }) => {
      return clean(extractTextFromHTML(description ?? ''), 60) || number;
    },
    detail: (record) => {
      return [
        formatHoursMinutes(workedSeconds(record)),
        t(taskStatusOf(record)),
      ].join(' · ');
    },
  },
};

export const pathOf = (type: AiRecordType, id: string) => {
  const page = OVERVIEW_PAGES.includes(type) ? '' : '/edit';

  return `/${RECORDS[type].tool}/${id}${page}`;
};

export const remember = (type: AiRecordType, record?: AiRecord) => {
  if (record?.id) {
    labels.set(`${type}:${record.id}`, RECORDS[type].label(record));
  }
};

export const rowOf = (type: AiRecordType, record: AiRecord): AiRow => {
  const { label, detail, amount } = RECORDS[type];

  return {
    type,
    id: record.id,
    label: label(record),
    title:
      record.client?.display_name ??
      record.vendor?.name ??
      record.project?.name,
    detail: detail?.(record),
    amount: amount && money(amount(record), currencyIdOf(type, record)),
    isLate:
      type === 'invoice' &&
      ['2', '3'].includes(record.status_id) &&
      daysLate(record as Invoice, dayjs(today())) > 0,
  };
};

export const modelFacts = (type: AiRecordType, record: AiRecord) => {
  const { fields, facts } = RECORDS[type];

  return {
    ...factsOf(record, fields),
    ...pickBy(facts?.(record), (value) => value || value === 0),
  };
};

export const readRecord = async (
  type: AiRecordType,
  id: string,
  query: Record<string, string> = {}
): Promise<AiRecord> => {
  const { tool, include } = RECORDS[type];

  const { data } = await callTool<{ data: AiRecord }>({
    tool,
    operation: 'show',
    parameters: { [type]: id },
    query: { ...(include && { include }), ...query },
  });

  remember(type, data);
  remember('client', data.client);

  return data;
};

export const inParallel = async <T, R>(
  items: T[],
  run: (item: T) => Promise<R>
) => {
  const results: R[] = [];
  const queue = [...items.entries()];

  const work = async () => {
    for (let next = queue.shift(); next; next = queue.shift()) {
      const [index, item] = next;

      results[index] = await run(item);
    }
  };

  await Promise.all(Array.from({ length: PARALLEL_READS }, work));

  return results;
};
