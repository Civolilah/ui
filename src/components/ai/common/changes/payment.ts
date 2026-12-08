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
import { pickBy, round, sumBy, uniqBy } from 'lodash';
import { trans } from '$app/common/helpers';
import { Client } from '$app/common/interfaces/client';
import { callTool } from '$app/common/queries/ai';
import {
  CREDIT_PAYMENT_TYPE,
  currencyOf,
  formatDate,
  money,
  paymentTypeId,
  paymentTypeName,
  statics,
  today,
} from '../context';
import {
  AiInput,
  day,
  flag,
  id,
  line,
  listOf,
  objectOf,
  positive,
  Shape,
} from '../input';
import { indexCall } from '../reads';
import {
  AiRecord,
  clientCurrency,
  inParallel,
  readRecord,
  settingOf,
} from '../records';
import { AiPage } from '../results';
import {
  AiChangeTool,
  assertCanCreate,
  assertPrecision,
  field,
  invalid,
  settleCreation,
  undoNote,
} from './change';
import { contactLabel, recipientsOf } from './recipients';

interface Part {
  invoice: AiRecord;
  amount: number;
}

const NOT_RECEIVED = ['2', '3'];

const PAYMENT: Shape = {
  client_id: id,
  amount: positive,
  invoices: listOf(
    objectOf({ invoice_id: id, amount: positive }, ['invoice_id', 'amount']),
    25
  ),
  date: day,
  payment_type: line,
  transaction_reference: line,
  currency: line,
  email_receipt: flag,
};

const problemOf = ({ invoice, amount }: Part, clientId: string) => {
  if (invoice.client_id !== clientId) {
    return "another client's";
  }

  if (invoice.is_deleted || invoice.status_id === '1') {
    return invoice.is_deleted
      ? 'deleted'
      : 'a draft: it must be sent or marked sent before it is paid';
  }

  if (!['2', '3'].includes(invoice.status_id) || invoice.balance <= 0) {
    return 'nothing is owed on it';
  }

  return amount > invoice.balance ? `owes only ${invoice.balance}` : undefined;
};

const readParts = async ({ client_id, amount, invoices = [] }: AiInput) => {
  if (uniqBy(invoices, 'invoice_id').length < invoices.length) {
    throw invalid('invoices lists one of them twice.');
  }

  if (round(sumBy(invoices, 'amount'), 6) > amount) {
    throw invalid('The invoices add up to more than the amount received.');
  }

  const parts = await inParallel(
    invoices as { invoice_id: string; amount: number }[],
    async (part): Promise<Part> => ({
      invoice: await readRecord('invoice', part.invoice_id),
      amount: part.amount,
    })
  );

  const problems = parts.flatMap((part) => {
    const problem = problemOf(part, client_id);

    return problem ? `invoice ${part.invoice.number} (${problem})` : [];
  });

  if (problems.length) {
    throw invalid(`Not possible: ${problems.join(', ')}.`);
  }

  return parts;
};

const isDuplicate = async (clientId: string, date: string, amount: number) => {
  const { data } = await callTool<AiPage>(
    indexCall('payments', {
      client_id: clientId,
      date_range: `date,${date},${date} 23:59:59`,
      status: 'active,archived',
      sort: 'date|desc',
    })
  );

  return data.some((payment) => {
    return (
      !NOT_RECEIVED.includes(payment.status_id) && payment.amount === amount
    );
  });
};

const typeIdOf = (client: Client, { payment_type }: AiInput) => {
  if (!payment_type) {
    return settingOf(client, 'payment_type_id');
  }

  const typeId = paymentTypeId(payment_type);

  if (!typeId) {
    throw invalid(
      `payment_type must be one of: ${statics()
        .payment_types.filter(({ id }) => id !== CREDIT_PAYMENT_TYPE)
        .map(({ name }) => name)
        .join(', ')}.`
    );
  }

  return typeId;
};

const receiptTo = (client: Client, parts: Part[], isWanted?: boolean) => {
  if (!isWanted) {
    return undefined;
  }

  const recipients = recipientsOf('payment', {
    client,
    invoices: parts.map(({ invoice }) => invoice),
  });

  if (!recipients?.length) {
    throw invalid(
      'There is nobody to email the receipt to; leave email_receipt out.'
    );
  }

  return recipients.map(contactLabel).join(', ');
};

const enterPayment: AiChangeTool = {
  shape: PAYMENT,
  required: ['client_id', 'amount'],
  prepare: async (input) => {
    assertCanCreate('payment');

    const { amount, email_receipt, transaction_reference } = input;
    const date = input.date ?? today();

    if (date > today()) {
      throw invalid('date is in the future.');
    }

    const client = (await readRecord('client', input.client_id)) as Client;

    if (client.is_deleted) {
      throw invalid('The client is deleted.');
    }

    const currencyId = clientCurrency(client);
    const currency = currencyOf(currencyId);

    if (input.currency && input.currency.toUpperCase() !== currency?.code) {
      throw invalid(
        `The client pays in ${currency?.code}: the user records money in another currency on the payments screen.`
      );
    }

    assertPrecision(amount, currencyId);

    const parts = await readParts(input);
    const typeId = typeIdOf(client, input);
    const receipt = receiptTo(client, parts, email_receipt);
    const unapplied = round(amount - sumBy(parts, 'amount'), 6);

    const undo = t('assistant_payment_undo');

    return {
      card: {
        type: 'payment',
        title: t('enter_payment'),
        effect: t('assistant_enter_payment_effect'),
        risk: trans(
          receipt ? 'assistant_risk_receipt' : 'assistant_risk_books',
          { undo }
        ),
        fields: [
          field('client_id', t('client'), client.display_name),
          field('amount', t('amount'), money(amount, currencyId), {
            value: String(amount),
            input: 'text',
          }),
          field('date', t('payment_date'), formatDate(date), {
            value: date,
            input: 'date',
          }),
          field(
            'payment_type',
            t('payment_type'),
            paymentTypeName(typeId) ?? '',
            {
              value: paymentTypeName(typeId) ?? '',
              input: 'select',
              options: statics()
                .payment_types.filter(({ id }) => id !== CREDIT_PAYMENT_TYPE)
                .map((type) => ({
                  value: paymentTypeName(type.id) ?? type.name,
                  label: paymentTypeName(type.id) ?? type.name,
                })),
            }
          ),
          field(
            'transaction_reference',
            t('transaction_reference'),
            transaction_reference ?? '',
            { value: transaction_reference ?? '', input: 'text' }
          ),
          field('receipt', t('receipt'), receipt ?? ''),
        ],
        items: parts.map((part) => {
          const left = round(part.invoice.balance - part.amount, 6);

          return {
            label: `${t('invoice')} ${part.invoice.number}`,
            detail: left
              ? trans('assistant_payment_part', {
                  amount: money(left, currencyId),
                })
              : (t('assistant_payment_full') ?? ''),
            value: money(part.amount, currencyId),
          };
        }),
        totals: [
          ...(unapplied
            ? [field('unapplied', t('unapplied'), money(unapplied, currencyId))]
            : []),
          field('total', t('total'), money(amount, currencyId)),
        ],
        warnings: (await isDuplicate(client.id, date, amount))
          ? [
              trans('assistant_payment_duplicate', {
                amount: money(amount, currencyId),
              }),
            ]
          : [],
      },
      call: {
        tool: 'payments',
        operation: 'store',
        data: pickBy(
          {
            client_id: client.id,
            amount,
            invoices: input.invoices,
            date,
            type_id: typeId,
            transaction_reference,
            email_receipt: String(Boolean(email_receipt)),
          },
          (value) => value !== undefined
        ),
      },
      logIds: [client.id],
      settle: settleCreation({
        type: 'payment',
        name: 'payment',
        title: 'assistant_enter_payment_done',
        total: amount,
        relations: { client },
        note: undoNote('assistant_payment_undo'),
        hint: receipt ? 'The receipt was emailed.' : 'No receipt was emailed.',
      }),
    };
  },
};

export const PAYMENT_CHANGES: Record<string, AiChangeTool> = {
  enter_payment: enterPayment,
};
