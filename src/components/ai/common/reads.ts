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
import { mapValues, orderBy, pickBy, round, sumBy } from 'lodash';
import { trans } from '$app/common/helpers';
import {
  AiAnswerRow,
  AiCall,
  AiRecordType,
  AiToolResult,
} from '$app/common/interfaces/ai';
import { AiError, callTool } from '$app/common/queries/ai';
import { company, money, today } from './context';
import {
  AiInput,
  day,
  flag,
  id,
  integerFrom,
  line,
  oneOf,
  Shape,
} from './input';
import {
  AiRecord,
  clean,
  currencyIdOf,
  factsOf,
  labels,
  modelFacts,
  RECORDS,
  readRecord,
} from './records';
import { AiPage, toAnswer, toList, toResult } from './results';
import { calculate } from './totals';

export interface AiTool {
  shape?: Shape;
  required?: string[];
  run: (input: AiInput) => AiToolResult | Promise<AiToolResult>;
}

interface Flow {
  amount: number;
  count: number;
}

interface Bucket {
  period: string;
  inflows: Record<
    'outstanding_invoices' | 'recurring_invoices' | 'quote_pipeline',
    Flow
  >;
  outflows: Record<'recurring_expenses' | 'one_off_expenses', Flow>;
}

interface Payer {
  client_id: string;
  client_name: string;
  avg_payment_days: number;
  total_invoices: number;
  late_invoices: number;
}

export const FREQUENCIES = [
  'daily',
  'weekly',
  'two_weeks',
  'four_weeks',
  'monthly',
  'two_months',
  'three_months',
  'four_months',
  'six_months',
  'annually',
  'two_years',
  'three_years',
];

const SORTS: Record<string, string> = {
  amount_desc: 'amount|desc',
  balance_desc: 'balance|desc',
  date_desc: 'date|desc',
  due_date_asc: 'due_date|asc',
  name_asc: 'name|asc',
  next_send_date_asc: 'next_send_date_client|asc',
  paid_to_date_desc: 'paid_to_date|desc',
  valid_until_asc: 'due_date|asc',
};

const TASK_STATUSES: Record<string, string> = {
  unbilled: 'uninvoiced',
  billed: 'invoiced',
};

const LINE_ITEM_FIELDS = [
  'product_key',
  'notes',
  'cost',
  'quantity',
  'discount',
  'line_total',
  'type_id',
  'tax_name1',
  'tax_rate1',
  'tax_name2',
  'tax_rate2',
  'tax_name3',
  'tax_rate3',
];

const NOTHING_DUE: Record<string, string> = {
  '1': 'assistant_breakdown_draft',
  '5': 'assistant_breakdown_cancelled',
  '6': 'assistant_breakdown_reversed',
};

const PAGE: Shape = { page: integerFrom(1) };
const LIST: Shape = { archived: flag, number: line, search: line, ...PAGE };
const DATES: Shape = { date_from: day, date_to: day };

const range = (column: string, from?: string, to?: string) => {
  if (!from && !to) {
    return undefined;
  }

  if (!from || !to || from > to) {
    throw new AiError('invalid', 'Give both dates, the earlier one first.');
  }

  return `${column},${from},${to} 23:59:59`;
};

const statusOf = ({ archived }: AiInput, usual = 'active,archived') => {
  return archived ? 'archived' : usual;
};

export const indexCall = (
  tool: string,
  query: Record<string, unknown>
): AiCall => {
  return {
    tool,
    operation: 'index',
    query: mapValues(
      pickBy({ per_page: 25, ...query }, (value) => value !== undefined),
      String
    ),
  };
};

const find = async (type: AiRecordType, query: Record<string, unknown>) => {
  const { tool, include } = RECORDS[type];

  return toList(
    type,
    await callTool<AiPage>(indexCall(tool, { ...query, include }))
  );
};

const lookup = (tool: string, fields: string[], sort?: string): AiTool => {
  return {
    shape: sort ? { search: line, ...PAGE } : PAGE,
    run: async ({ search, page }) => {
      const { data, meta } = await callTool<AiPage>(
        indexCall(tool, { status: 'active', filter: search, sort, page })
      );

      return toResult(
        tool,
        data.map((record) => factsOf(record, fields)),
        {
          total: meta.pagination.total,
          complete: meta.pagination.total <= data.length,
        }
      );
    },
  };
};

const get = (type: AiRecordType): AiTool => {
  return {
    shape: { id },
    required: ['id'],
    run: async (input) => {
      const record = await readRecord(type, input.id);

      return toResult(RECORDS[type].tool, [
        {
          ...modelFacts(type, record),
          ...(record.line_items && {
            line_items: record.line_items.map((item: AiRecord) =>
              factsOf(item, LINE_ITEM_FIELDS)
            ),
          }),
        },
      ]);
    },
  };
};

const explain = (type: 'invoice' | 'quote'): AiTool => {
  return {
    shape: { id },
    required: ['id'],
    run: async (input) => {
      const record = await readRecord(type, input.id);
      const currencyId = currencyIdOf(type, record);

      const { steps, total } = calculate(
        {
          ...record,
          line_items: record.line_items.filter(
            (item: AiRecord) => !item.is_optional
          ),
        },
        currencyId
      );

      const difference = round(record.amount - total, 6);

      if (difference) {
        steps.push({ label: t('adjustment'), amount: difference });
      }

      const totals = [
        { label: t('total'), amount: record.amount },
        ...(type === 'invoice' && record.status_id !== '1'
          ? [
              { label: t('paid_to_date'), amount: -record.paid_to_date },
              { label: t('balance_due'), amount: record.balance },
            ]
          : []),
      ];

      return toAnswer(
        'breakdown',
        {
          title: `${t(type)} ${record.number}`,
          rows: [
            ...steps.map(({ label, amount }) => ({
              label,
              value: money(amount, currencyId),
            })),
            ...totals.map(({ label, amount }) => ({
              label,
              value: money(amount, currencyId),
              isTotal: true,
            })),
          ],
          note:
            type === 'invoice' && NOTHING_DUE[record.status_id]
              ? (t(NOTHING_DUE[record.status_id]) ?? '')
              : undefined,
        },
        [
          modelFacts(type, record),
          ...[...steps, ...totals].map(({ label, amount }) => ({
            step: label,
            amount,
          })),
        ],
        { currency_id: currencyId }
      );
    },
  };
};

const aging: AiTool = {
  shape: {},
  run: async () => {
    const body = await callTool<Record<string, AiRecord>>({
      tool: 'charts',
      operation: 'analytics_totals',
    });

    const rows = Object.entries(body)
      .filter(([currencyId, figures]) => figures?.aging && currencyId !== '999')
      .map(([currencyId, { aging: figures }]) => {
        const { total, current_amount, ...rest } = figures;

        return {
          currency_id: currencyId,
          total: Number(total),
          current: Number(current_amount),
          overdue: round(total - current_amount, 6),
          ...rest,
        };
      });

    return toResult('aging', rows);
  },
};

const cashflow: AiTool = {
  shape: {},
  run: async () => {
    const start = dayjs(today());

    const { buckets } = await callTool<{ buckets: Bucket[] }>({
      tool: 'charts',
      operation: 'cashflow_forecast',
      data: {
        start_date: start.subtract(1, 'day').format('YYYY-MM-DD'),
        end_date: start.add(90, 'day').format('YYYY-MM-DD'),
        bucket_type: 'daily',
      },
    });

    const expected = (from: number, to: number) => {
      return sumBy(buckets, ({ period, inflows }) => {
        const days = dayjs(period).diff(start, 'day');

        return days > from && days <= to
          ? Number(inflows.outstanding_invoices.amount)
          : 0;
      });
    };

    const total = (amount: (bucket: Bucket) => number) => {
      return round(sumBy(buckets, amount), 2);
    };

    const periods = [
      { label: 'assistant_cashflow_expected_by_now', from: -Infinity, to: 0 },
      { label: 'assistant_cashflow_next_30_days', from: 0, to: 30 },
      { label: 'assistant_cashflow_31_to_60_days', from: 30, to: 60 },
      { label: 'assistant_cashflow_61_to_90_days', from: 60, to: 90 },
      { label: 'total', from: -Infinity, to: Infinity },
    ].map(({ label, from, to }) => ({
      label: t(label),
      amount: round(expected(from, to), 2),
      isTotal: label === 'total',
    }));

    return toAnswer(
      'cashflow',
      {
        title: t('assistant_cashflow_title') ?? '',
        rows: periods.map(({ label, amount, isTotal }) => ({
          label,
          value: money(amount),
          isTotal,
        })),
        note: t('assistant_cashflow_how') ?? '',
      },
      periods.map(({ label, amount }) => ({ period: label, amount })),
      {
        currency_id: company().settings.currency_id,
        not_included: {
          recurring_to_send: total(({ inflows }) =>
            Number(inflows.recurring_invoices.amount)
          ),
          open_quotes: total(({ inflows }) =>
            Number(inflows.quote_pipeline.amount)
          ),
          planned_expenses: total(
            ({ outflows }) =>
              Number(outflows.recurring_expenses.amount) +
              Number(outflows.one_off_expenses.amount)
          ),
        },
        note: 'An estimate from how long each client usually takes to pay: say "expected", never "will".',
      }
    );
  },
};

const latePayers: AiTool = {
  shape: { client_id: id },
  run: async (input) => {
    const { clients, company_summary } = await callTool<{
      clients: Payer[];
      company_summary?: { avg_payment_days: number };
    }>({ tool: 'charts', operation: 'client_payment_analytics' });

    const payers = input.client_id
      ? clients.filter(({ client_id }) => client_id === input.client_id)
      : orderBy(
          clients.filter(
            ({ late_invoices, total_invoices }) =>
              late_invoices > 0 && total_invoices > 1
          ),
          [
            ({ late_invoices, total_invoices }) =>
              late_invoices / total_invoices,
            'late_invoices',
          ],
          ['desc', 'desc']
        ).slice(0, 10);

    payers.forEach(({ client_id, client_name }) => {
      labels.set(`client:${client_id}`, client_name);
    });

    const rows: AiAnswerRow[] = payers.map((payer) => ({
      label: payer.client_name,
      path: `/clients/${payer.client_id}`,
      detail: trans('assistant_payers_late', {
        late: payer.late_invoices,
        count: payer.total_invoices,
      }),
      value: `${Math.round(payer.avg_payment_days)} ${t('days')}`,
    }));

    return toAnswer(
      'payers',
      {
        title:
          t(
            input.client_id ? 'assistant_payers_one' : 'assistant_payers_title'
          ) ?? '',
        rows: rows.length
          ? rows
          : [
              {
                label: t(
                  input.client_id
                    ? 'assistant_payers_unknown'
                    : 'assistant_payers_none'
                ),
              },
            ],
        note: `${t('assistant_payers_how')} ${t('assistant_payers_late_how')}`,
      },
      payers.map((payer) => ({
        client: clean(payer.client_name),
        client_id: payer.client_id,
        average_days_to_pay: Math.round(payer.avg_payment_days),
        paid_invoices: payer.total_invoices,
        paid_after_due_date: payer.late_invoices,
      })),
      {
        company_average_days: company_summary?.avg_payment_days,
        note: 'Only paid invoices count, and late goes by the first payment. Never call anyone a risk or a bad payer, and never say anyone pays on time.',
      }
    );
  },
};

export const READS: Record<string, AiTool> = {
  find_invoices: {
    shape: {
      ...LIST,
      ...DATES,
      status: oneOf(['draft', 'unpaid', 'overdue', 'paid', 'cancelled']),
      client_id: id,
      date_field: oneOf(['date', 'due_date']),
      sort: oneOf(['date_desc', 'due_date_asc', 'balance_desc']),
    },
    run: (input) => {
      const isOverdue = input.status === 'overdue';

      return find('invoice', {
        status: statusOf(input),
        filter_deleted_clients: true,
        ...(isOverdue ? { overdue: true } : { client_status: input.status }),
        client_id: input.client_id,
        number: input.number,
        filter: input.search,
        date_range: range(
          input.date_field ?? 'date',
          input.date_from,
          input.date_to
        ),
        sort: SORTS[input.sort ?? (isOverdue ? 'due_date_asc' : 'date_desc')],
        page: input.page,
      });
    },
  },
  find_quotes: {
    shape: {
      ...LIST,
      ...DATES,
      status: oneOf([
        'draft',
        'sent',
        'approved',
        'rejected',
        'expired',
        'converted',
        'cancelled',
      ]),
      client_id: id,
      date_field: oneOf(['date', 'valid_until']),
      sort: oneOf(['date_desc', 'valid_until_asc', 'amount_desc']),
    },
    run: (input) => {
      return find('quote', {
        status: statusOf(input),
        filter_deleted_clients: true,
        client_status: input.status,
        client_id: input.client_id,
        number: input.number,
        filter: input.search,
        date_range: range(
          input.date_field === 'valid_until' ? 'due_date' : 'date',
          input.date_from,
          input.date_to
        ),
        sort: SORTS[input.sort ?? 'date_desc'],
        page: input.page,
      });
    },
  },
  find_recurring_invoices: {
    shape: {
      ...LIST,
      status: oneOf(['draft', 'active', 'paused', 'completed']),
      client_id: id,
      frequency: oneOf(FREQUENCIES),
      next_send_from: day,
      next_send_to: day,
      sort: oneOf(['next_send_date_asc', 'amount_desc']),
    },
    run: (input) => {
      const dates = range(
        'next_send_date_client',
        input.next_send_from,
        input.next_send_to
      );

      if (dates && input.status && input.status !== 'active') {
        throw new AiError('invalid', 'Only active ones have a next send date.');
      }

      const isSearch = input.archived || input.number || input.search;
      const isUpcoming = dates || input.sort === 'next_send_date_asc';
      const usual = isUpcoming ? 'active' : 'draft,active,paused';

      return find('recurring_invoice', {
        status: statusOf(input, 'active'),
        filter_deleted_clients: true,
        client_status: input.status ?? (isSearch ? undefined : usual),
        client_id: input.client_id,
        number: input.number,
        filter: input.search,
        frequency_id: input.frequency
          ? FREQUENCIES.indexOf(input.frequency) + 1
          : undefined,
        date_range: dates,
        sort: SORTS[input.sort ?? 'next_send_date_asc'],
        page: input.page,
      });
    },
  },
  find_clients: {
    shape: {
      ...LIST,
      sort: oneOf(['balance_desc', 'name_asc', 'paid_to_date_desc']),
    },
    run: (input) => {
      return find('client', {
        status: statusOf(input),
        filter: input.search,
        number: input.number,
        sort: SORTS[input.sort ?? 'name_asc'],
        page: input.page,
      });
    },
  },
  find_payments: {
    shape: { ...PAGE, ...DATES, archived: flag, client_id: id, number: line },
    run: (input) => {
      return find('payment', {
        status: statusOf(input),
        client_id: input.client_id,
        number: input.number,
        date_range: range('date', input.date_from, input.date_to),
        sort: SORTS.date_desc,
        page: input.page,
      });
    },
  },
  find_products: {
    shape: { ...PAGE, archived: flag, search: line, product_key: line },
    run: (input) => {
      return find('product', {
        status: statusOf(input, 'active'),
        filter: input.search,
        product_key: input.product_key,
        page: input.page,
      });
    },
  },
  find_vendors: {
    shape: LIST,
    run: (input) => {
      return find('vendor', {
        status: statusOf(input),
        filter: input.search,
        number: input.number,
        sort: SORTS.name_asc,
        page: input.page,
      });
    },
  },
  find_expenses: {
    shape: {
      ...LIST,
      ...DATES,
      status: oneOf(['unpaid', 'to_invoice', 'invoiced']),
      vendor_id: id,
      category_id: id,
      client_id: id,
      project_id: id,
      sort: oneOf(['date_desc', 'amount_desc']),
    },
    run: (input) => {
      return find('expense', {
        status: statusOf(input),
        client_status: input.status === 'to_invoice' ? 'pending' : input.status,
        vendor_id: input.vendor_id,
        categories: input.category_id,
        client_id: input.client_id,
        project_id: input.project_id,
        number: input.number,
        filter: input.search,
        date_range: range('date', input.date_from, input.date_to),
        sort: SORTS[input.sort ?? 'date_desc'],
        page: input.page,
      });
    },
  },
  find_projects: {
    shape: { ...PAGE, archived: flag, search: line, client_id: id },
    run: (input) => {
      return find('project', {
        status: statusOf(input, 'active'),
        client_id: input.client_id,
        filter: input.search,
        sort: SORTS.name_asc,
        page: input.page,
      });
    },
  },
  find_tasks: {
    shape: {
      ...LIST,
      status: oneOf(['running', 'unbilled', 'billed']),
      client_id: id,
      project_id: id,
    },
    run: (input) => {
      const isRunning = input.status === 'running';

      if (isRunning && input.search) {
        throw new AiError('invalid', 'Running tasks can not be searched.');
      }

      return find('task', {
        status: statusOf(input, 'active'),
        sort: SORTS.date_desc,
        client_status: TASK_STATUSES[input.status],
        filter: isRunning ? ',0,"' : input.search,
        client_id: input.client_id,
        project_id: input.project_id,
        number: input.number,
        page: input.page,
      });
    },
  },
  list_expense_categories: lookup(
    'expense_categories',
    ['id', 'name'],
    SORTS.name_asc
  ),
  list_tax_rates: lookup('tax_rates', ['id', 'name', 'rate']),
  list_payment_terms: lookup('payment_terms', ['id', 'name', 'num_days']),
  get_invoice: get('invoice'),
  get_quote: get('quote'),
  get_recurring_invoice: get('recurring_invoice'),
  get_client: get('client'),
  explain_invoice: explain('invoice'),
  explain_quote: explain('quote'),
  get_aging_totals: aging,
  cashflow_outlook: cashflow,
  late_payers: latePayers,
};
