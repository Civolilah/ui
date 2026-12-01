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
import { cloneDeep } from 'lodash';
import { blankInvitation } from '$app/common/constants/blank-invitation';
import { blankLineItem } from '$app/common/constants/blank-line-item';
import { ModuleBitmask } from '$app/common/enums/module-bitmask';
import { date, endpoint, trans } from '$app/common/helpers';
import { InvoiceSum } from '$app/common/helpers/invoices/invoice-sum';
import { InvoiceSumInclusive } from '$app/common/helpers/invoices/invoice-sum-inclusive';
import { Number as NumberHelper } from '$app/common/helpers/number';
import { request } from '$app/common/helpers/request';
import { AiCreated } from '$app/common/interfaces/ai';
import { Client } from '$app/common/interfaces/client';
import { Country } from '$app/common/interfaces/country';
import { Currency } from '$app/common/interfaces/currency';
import { Invoice } from '$app/common/interfaces/invoice';
import { Invitation } from '$app/common/interfaces/purchase-order';
import { company, statics, today } from '../context';
import { isEmpty } from '../fields';
import { Module, Values } from '../module';

interface Item {
  description: string | null;
  cost: number | null;
  quantity: number | null;
  amount?: number | null;
}

interface InvoiceValues extends Values {
  client: string;
  items?: Item[];
  period_start?: string;
  period_end?: string;
  currency?: string;
  date?: string;
  due_date?: string;
  po_number?: string;
  public_notes?: string;
}

interface InvoiceData {
  client: Client;
  currency?: Currency;
  country?: Country;
  dateFormat: string;
  requestedCurrency?: string;
  invoice: Invoice;
  tax: number;
  total: number;
}

const TAX_RATES = ['1', '2', '3'] as const;

const load = async <T>(url: string): Promise<T> => {
  const response = await request('GET', url, undefined, {
    skipIntercept: true,
  });

  return response.data.data;
};

const defaultTaxes = (client: Client) => {
  const { enabled_tax_rates, settings } = company();
  const levels = [client.settings, client.group_settings?.settings, settings];

  if (client.is_tax_exempt) {
    return {};
  }

  return Object.fromEntries(
    TAX_RATES.slice(0, enabled_tax_rates).flatMap((index) => {
      const level =
        levels.find((item) => item?.[`tax_name${index}`]) ?? settings;

      return [
        [`tax_name${index}`, level[`tax_name${index}`]],
        [`tax_rate${index}`, level[`tax_rate${index}`]],
      ];
    })
  );
};

const usesInclusiveTaxes = (client: Client) => {
  return (
    [
      client.settings.inclusive_taxes,
      client.group_settings?.settings.inclusive_taxes,
      company().settings.inclusive_taxes,
    ].find((value) => typeof value === 'boolean') ?? false
  );
};

const money = ({ currency, country }: InvoiceData, value: number) => {
  return currency && country
    ? NumberHelper.formatMoney(value, currency, country)
    : String(value);
};

const createdOf = (data: InvoiceData, invoice: Invoice): AiCreated => {
  const { client } = data;

  return {
    entity: 'invoices',
    id: invoice.id,
    label: `${t('invoice')} ${invoice.number}`,
    detail:
      invoice.client_id === client.id
        ? `${client.display_name} · ${money(data, invoice.amount)}`
        : undefined,
  };
};

const notesOf = ({ description }: Item, period: string) => {
  if (!period) {
    return description ?? '';
  }

  return description ? `${description} (${period})` : period;
};

const costOf = ({ cost, amount }: Item, quantity: number) => {
  if (typeof amount === 'number' && quantity) {
    return amount / quantity;
  }

  return cost ?? 0;
};

const resolveItems = async (value: unknown, values: Values) => {
  const known = Array.isArray(values.items) ? (values.items as Item[]) : [];

  const items = (value as Item[])
    .filter((item) => !Object.values(item).every(isEmpty))
    .map((item, index) => {
      return typeof item.cost === 'number' &&
        item.amount === known[index]?.amount
        ? { ...item, amount: null }
        : item;
    });

  return items.length ? { value: items } : undefined;
};

export const createInvoice: Module<InvoiceValues, InvoiceData> = {
  key: 'invoice.create',
  description: 'Create a one-off invoice for a client',
  help: 'Create new invoices from a plain description: who to bill, hours with an hourly rate, fixed prices or line totals, several lines, a service period, the invoice and due date, a PO number and a note for the client. The currency comes from the client.',
  permission: 'create_invoice',
  bitmask: ModuleBitmask.Invoices,
  fields: [
    {
      key: 'client',
      type: 'client',
      required: true,
      question: 'ai_question_client',
      description: 'Name of the client to invoice',
    },
    {
      key: 'items',
      type: 'list',
      description:
        'Line items. When the user adds or changes items, return the complete list including the known items.',
      resolve: resolveItems,
      fields: [
        {
          key: 'description',
          type: 'text',
          description:
            "What was sold or worked on, in the user's words, without the quantity or price",
        },
        {
          key: 'cost',
          type: 'number',
          description:
            'Price of one unit, e.g. the hourly rate. null when the user gives a total for the line instead',
        },
        {
          key: 'quantity',
          type: 'number',
          description: 'Number of units, e.g. hours worked',
        },
        {
          key: 'amount',
          type: 'number',
          description:
            'Total price of the line, only when the user gives a total instead of a price per unit, e.g. 25 for "7 hours, 25 USD in total". null when the user gives a price per unit',
        },
      ],
    },
    {
      key: 'period_start',
      type: 'date',
      description: 'First day of the service period, e.g. "from today"',
    },
    {
      key: 'period_end',
      type: 'date',
      after: 'period_start',
      description:
        'Last day of the service period, e.g. "and the next 7 days" is days_from_today 7',
    },
    {
      key: 'currency',
      type: 'text',
      description:
        'ISO code of the currency the user named, e.g. USD. The invoice always uses the currency of the client, so this cannot change it',
    },
    { key: 'date', type: 'date', description: 'Invoice date' },
    { key: 'due_date', type: 'date', after: 'date', description: 'Due date' },
    {
      key: 'po_number',
      type: 'text',
      description: 'Purchase order (PO) number',
    },
    {
      key: 'public_notes',
      type: 'text',
      description: 'Note to show on the invoice',
    },
  ],
  prepare: async (values) => {
    const [client, blank] = await Promise.all([
      load<Client>(
        endpoint('/api/v1/clients/:id?include=group_settings', {
          id: values.client,
        })
      ),
      load<Invoice>(endpoint('/api/v1/invoices/create')),
    ]);

    const { settings } = company();
    const { currencies, countries, date_formats } = await statics();

    const dateFormat =
      date_formats.find((format) => format.id === settings.date_format_id)
        ?.format_moment ?? 'YYYY-MM-DD';

    const invoiceDate = values.date || (await today());

    const terms =
      client.settings.payment_terms ||
      client.group_settings?.settings.payment_terms ||
      settings.payment_terms;

    const period = [values.period_start, values.period_end]
      .filter(Boolean)
      .map((value) => date(value as string, dateFormat))
      .join(' - ');

    const currency = currencies.find(
      ({ id }) => id === (client.settings.currency_id || settings.currency_id)
    );

    const invoice: Invoice = {
      ...blank,
      ...defaultTaxes(client),
      client_id: client.id,
      date: invoiceDate,
      due_date:
        values.due_date ??
        (terms
          ? dayjs(invoiceDate).add(Number(terms), 'day').format('YYYY-MM-DD')
          : ''),
      po_number: values.po_number ?? blank.po_number,
      public_notes: values.public_notes ?? blank.public_notes,
      uses_inclusive_taxes: usesInclusiveTaxes(client),
      line_items: (values.items ?? []).map((item) => {
        const quantity = item.quantity ?? 1;

        return {
          ...blankLineItem(),
          notes: notesOf(item, period),
          cost: costOf(item, quantity),
          quantity,
        };
      }),
    };

    const sum =
      currency &&
      (invoice.uses_inclusive_taxes
        ? new InvoiceSumInclusive(
            cloneDeep(invoice),
            currency,
            settings.e_invoice_type
          ).build()
        : new InvoiceSum(
            cloneDeep(invoice),
            currency,
            settings.e_invoice_type
          ).build());

    return {
      client,
      currency,
      country: countries.find(
        ({ id }) => id === (client.country_id || settings.country_id)
      ),
      dateFormat,
      requestedCurrency: values.currency?.toUpperCase(),
      invoice,
      tax: sum ? sum.totalTaxes : 0,
      total: sum ? sum.total : 0,
    };
  },
  validate: ({ client, currency, requestedCurrency }) => {
    if (
      !currency ||
      !requestedCurrency ||
      requestedCurrency === currency.code
    ) {
      return [];
    }

    return [
      trans('ai_currency_mismatch', {
        requested: requestedCurrency,
        name: client.display_name,
        currency: currency.code,
      }),
    ];
  },
  summary: (data) => {
    const { client, invoice, currency, dateFormat, tax, total } = data;

    return {
      title: t('new_invoice'),
      fields: [
        {
          key: 'client',
          label: t('client'),
          value: client.id,
          text: client.display_name,
          input: 'client',
        },
        {
          key: 'date',
          label: t('invoice_date'),
          value: invoice.date,
          text: date(invoice.date, dateFormat),
          input: 'date',
        },
        {
          key: 'due_date',
          label: t('due_date'),
          value: invoice.due_date,
          text: date(invoice.due_date, dateFormat),
          input: 'date',
        },
        {
          key: 'po_number',
          label: t('po_number'),
          value: invoice.po_number,
          text: invoice.po_number,
          input: 'text',
        },
        {
          key: 'public_notes',
          label: t('public_notes'),
          value: invoice.public_notes,
          text: invoice.public_notes,
          input: 'text',
        },
        {
          key: 'currency',
          label: t('currency'),
          value: currency?.code ?? '',
          text: currency?.code ?? '',
        },
      ],
      items: invoice.line_items.map((item) => ({
        label: item.notes || t('item'),
        detail: `${item.quantity} × ${money(data, item.cost)}`,
        value: money(data, item.cost * item.quantity),
      })),
      totals: [
        ...(tax
          ? [
              {
                key: 'tax',
                label: t('tax'),
                value: String(tax),
                text: money(data, tax),
              },
            ]
          : []),
        {
          key: 'total',
          label: t('total'),
          value: String(total),
          text: money(data, total),
        },
      ],
    };
  },
  tasks: (data) => {
    return [
      {
        label: t('invoice'),
        run: async () => {
          const response = await request(
            'POST',
            endpoint('/api/v1/invoices'),
            data.invoice,
            { skipIntercept: true }
          );

          return createdOf(data, response.data.data);
        },
      },
    ];
  },
  saved: (data, record) => {
    return createdOf(data, record as Invoice);
  },
  draft: ({ client, invoice }) => {
    return {
      ...invoice,
      invitations: client.contacts
        .filter((contact) => contact.send_email)
        .map((contact) => ({
          ...(cloneDeep(blankInvitation) as unknown as Invitation),
          client_contact_id: contact.id,
          can_sign: contact.can_sign,
        })),
    };
  },
};
