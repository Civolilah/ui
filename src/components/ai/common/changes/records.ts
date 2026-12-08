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
import { pick, pickBy, uniqBy } from 'lodash';
import { trans } from '$app/common/helpers';
import { AiField, AiRecordType } from '$app/common/interfaces/ai';
import { Client } from '$app/common/interfaces/client';
import { AiError, callTool } from '$app/common/queries/ai';
import { formatHoursMinutes } from '$app/pages/tasks/common/helpers/calculate-time';
import {
  company,
  currencyOf,
  formatDate,
  money,
  paymentTypeId,
  paymentTypeName,
  simplify,
  statics,
  today,
  userId,
} from '../context';
import {
  AiInput,
  day,
  email,
  flag,
  id,
  integerFrom,
  line,
  numberFrom,
  positive,
  Shape,
  taxes,
  text,
  time,
} from '../input';
import { indexCall } from '../reads';
import {
  AiRecord,
  clientCurrency,
  expenseTotal,
  RECORDS,
  readRecord,
  settingOf,
} from '../records';
import { AiPage } from '../results';
import {
  AiChangeTool,
  AiPrepared,
  assertCanCreate,
  assertPrecision,
  field,
  invalid,
  settleCreation,
  undoNote,
} from './change';

type RecordType = Extract<
  AiRecordType,
  'client' | 'vendor' | 'product' | 'expense' | 'task' | 'project'
>;

interface Draft {
  type: RecordType;
  data: AiRecord;
  fields: AiField[];
  warnings: (string | undefined)[];
  relations?: Record<string, AiRecord | undefined>;
}

const SIMILAR_NAME_LENGTH = 4;
const DAY_START = '09:00';

const ADDRESS_KEYS = ['address1', 'address2', 'city', 'state', 'postal_code'];

const CONTACT: Shape = {
  name: line,
  contact_first_name: line,
  contact_last_name: line,
  contact_email: email,
  phone: line,
  address1: line,
  address2: line,
  city: line,
  state: line,
  postal_code: line,
  country: line,
  vat_number: line,
  currency: line,
};

const textField = (key: string, value: unknown, label = key) => {
  const shown = String(value ?? '');

  return field(key, t(label), shown, { value: shown, input: 'text' });
};

const dateField = (key: string, label: string, value?: string) => {
  return field(key, t(label), value ? formatDate(value) : '', {
    value: value ?? '',
    input: 'date',
  });
};

const moneyField = (
  key: string,
  label: string,
  value?: number,
  currencyId?: string
) => {
  return field(
    key,
    t(label),
    value === undefined ? '' : money(value, currencyId),
    { value: String(value ?? ''), input: 'text' }
  );
};

const taxText = (input: AiInput) => {
  return [1, 2, 3]
    .filter((index) => input[`tax_name${index}`])
    .map(
      (index) => `${input[`tax_name${index}`]} ${input[`tax_rate${index}`]}%`
    )
    .join(', ');
};

const currencyIdFrom = (code?: string) => {
  if (!code) {
    return undefined;
  }

  const currency = statics().currencies.find((item) => {
    return item.code === code.toUpperCase();
  });

  if (!currency) {
    throw invalid('currency must be a currency code (EUR).');
  }

  return currency.id;
};

const countryIdFrom = (code?: string) => {
  if (!code) {
    return undefined;
  }

  const country = statics().countries.find((item) => {
    return item.iso_3166_2 === code.toUpperCase();
  });

  if (!country) {
    throw invalid('country must be a two-letter ISO code (US, DE).');
  }

  return country.id;
};

const countryName = (countryId?: string) => {
  return statics().countries.find((item) => item.id === countryId)?.name ?? '';
};

const currencyName = (currencyId?: string) => {
  return currencyOf(currencyId)?.name ?? '';
};

const findSimilar = async (
  type: RecordType,
  query: Record<string, unknown>,
  isSimilar: (record: AiRecord) => boolean
) => {
  const { data } = await callTool<AiPage>(
    indexCall(RECORDS[type].tool, { status: 'active,archived', ...query })
  ).catch((error: AiError) => {
    if (error.type !== 'refused') {
      throw error;
    }

    return { data: [] };
  });

  return data.filter(isSimilar);
};

const similarWarning = (type: RecordType, records: AiRecord[]) => {
  const names = uniqBy(records, 'id').map(RECORDS[type].label);

  return names.length
    ? `${t(`assistant_similar_${type}`)} ${names.join(', ')}`
    : undefined;
};

const isSimilarName = (first = '', second = '') => {
  const [short, long] = [simplify(first), simplify(second)].sort(
    (one, other) => one.length - other.length
  );

  return (
    short === long ||
    (short.length >= SIMILAR_NAME_LENGTH && long.startsWith(short))
  );
};

const prepareRecord = ({
  type,
  data,
  fields,
  warnings,
  relations,
}: Draft): AiPrepared => {
  return {
    card: {
      type,
      title: t(`new_${type}`),
      effect: t(`assistant_create_${type}_effect`),
      risk: trans('assistant_risk_internal_undo', {
        undo: t(`assistant_create_${type}_undo`),
      }),
      fields,
      warnings: warnings.flatMap((warning) => warning ?? []),
    },
    call: {
      tool: RECORDS[type].tool,
      operation: 'store',
      data: pickBy(data, (value) => value !== undefined),
    },
    logIds: [data.client_id ?? data.vendor_id ?? []].flat(),
    settle: settleCreation({
      type,
      name: type,
      title: `assistant_create_${type}_done`,
      relations: pickBy(relations, Boolean),
      note: undoNote(`assistant_create_${type}_undo`),
    }),
  };
};

const createContact = (type: 'client' | 'vendor'): AiChangeTool => {
  return {
    shape: {
      ...CONTACT,
      ...(type === 'client' && { payment_terms: integerFrom(0, 999) }),
    },
    required: ['name'],
    prepare: async (input) => {
      assertCanCreate(type);

      const { name, contact_email, payment_terms } = input;
      const currencyId = currencyIdFrom(input.currency);
      const countryId = countryIdFrom(input.country);

      const contact = pickBy({
        first_name: input.contact_first_name,
        last_name: input.contact_last_name,
        email: contact_email,
        phone: input.phone,
      });

      const settings = pickBy({
        currency_id: currencyId,
        payment_terms: payment_terms?.toString(),
      });

      const [firstWord] = name.split(' ');

      const similar = await Promise.all(
        [firstWord, contact_email].filter(Boolean).map((filter) =>
          findSimilar(type, { filter }, (record) => {
            return (
              isSimilarName(record.name, name) ||
              record.contacts?.some((item: AiRecord) => {
                return contact_email && item.email === contact_email;
              })
            );
          })
        )
      );

      return prepareRecord({
        type,
        data: {
          name,
          contacts: Object.keys(contact).length ? [contact] : undefined,
          ...pick(input, ADDRESS_KEYS),
          country_id:
            countryId ??
            (type === 'vendor' ? company().settings.country_id : undefined),
          vat_number: input.vat_number,
          ...(type === 'vendor'
            ? { currency_id: currencyId }
            : {
                settings: Object.keys(settings).length ? settings : undefined,
              }),
        },
        fields: [
          textField('name', name),
          textField(
            'contact_first_name',
            input.contact_first_name,
            'first_name'
          ),
          textField('contact_last_name', input.contact_last_name, 'last_name'),
          textField('contact_email', contact_email, 'email'),
          textField('phone', input.phone),
          ...ADDRESS_KEYS.map((key) => textField(key, input[key])),
          field('country', t('country'), countryName(countryId), {
            value: input.country ?? '',
            input: 'text',
          }),
          textField('vat_number', input.vat_number),
          field('currency', t('currency'), currencyName(currencyId), {
            value: input.currency ?? '',
            input: 'text',
          }),
          ...(type === 'client'
            ? [
                field(
                  'payment_terms',
                  t('payment_terms'),
                  payment_terms === undefined
                    ? ''
                    : payment_terms
                      ? `${payment_terms} ${t('days')}`
                      : t('due_on_receipt'),
                  { value: String(payment_terms ?? ''), input: 'text' }
                ),
              ]
            : []),
        ],
        warnings: [similarWarning(type, similar.flat())],
      });
    },
  };
};

const createProduct: AiChangeTool = {
  shape: {
    product_key: line,
    price: numberFrom(0),
    notes: text,
    cost: numberFrom(0),
    quantity: positive,
    ...taxes,
  },
  required: ['product_key', 'price'],
  prepare: async (input) => {
    assertCanCreate('product');

    const similar = await findSimilar(
      'product',
      { product_key: input.product_key },
      ({ product_key }) => {
        return simplify(product_key) === simplify(input.product_key);
      }
    );

    return prepareRecord({
      type: 'product',
      data: input,
      fields: [
        textField('product_key', input.product_key),
        textField('notes', input.notes, 'description'),
        moneyField('price', 'price', input.price),
        moneyField('cost', 'cost', input.cost),
        textField('quantity', input.quantity),
        field('taxes', t('taxes'), taxText(input)),
      ],
      warnings: [similarWarning('product', similar)],
    });
  },
};

const readRelated = async (type: AiRecordType, recordId?: string) => {
  if (!recordId) {
    return undefined;
  }

  const record = await readRecord(type, recordId);

  if (record.is_deleted) {
    throw invalid(`The ${type} is deleted: leave it out or look it up again.`);
  }

  return record;
};

const readProjectAndClient = async ({ project_id, client_id }: AiInput) => {
  const project = await readRelated('project', project_id);

  if (project && client_id && project.client_id !== client_id) {
    throw invalid(
      "The project is not this client's: leave out the client or the project."
    );
  }

  return {
    project,
    client: (await readRelated('client', project?.client_id || client_id)) as
      | Client
      | undefined,
  };
};

const readCategory = async (categoryId?: string) => {
  if (!categoryId) {
    return undefined;
  }

  const { data } = await callTool<{ data: AiRecord }>({
    tool: 'expense_categories',
    operation: 'show',
    parameters: { expense_category: categoryId },
  });

  return data;
};

const emailsVendor = (vendor?: AiRecord) => {
  return (
    Boolean(company().notify_vendor_when_paid) &&
    Boolean(
      vendor?.contacts?.some((contact: AiRecord) => {
        return contact.send_email && contact.email;
      })
    )
  );
};

const paymentOf = (input: AiInput, date: string) => {
  const isPaid =
    input.paid ??
    (Boolean(input.paid_date) || Boolean(company().mark_expenses_paid));

  if (!isPaid) {
    return {};
  }

  const typeId = input.payment_type
    ? paymentTypeId(input.payment_type)
    : company().settings.default_expense_payment_type_id;

  if (input.payment_type && !typeId) {
    throw invalid('There is no payment type with that name.');
  }

  return {
    payment_date: input.paid_date ?? date,
    payment_type_id: typeId || undefined,
    transaction_reference: input.transaction_reference,
  };
};

const createExpense: AiChangeTool = {
  shape: {
    amount: positive,
    currency: line,
    date: day,
    vendor_id: id,
    category_id: id,
    client_id: id,
    billable: flag,
    project_id: id,
    ...taxes,
    tax_included: flag,
    paid: flag,
    paid_date: day,
    payment_type: line,
    transaction_reference: line,
    description: text,
  },
  required: ['amount'],
  prepare: async (input) => {
    assertCanCreate('expense');

    if (input.paid === false && input.paid_date) {
      throw invalid('paid_date goes only with an expense that is paid.');
    }

    if (input.paid_date > today()) {
      throw invalid('paid_date is in the future.');
    }

    const { amount, date = today() } = input;
    const { project, client } = await readProjectAndClient(input);
    const vendor = await readRelated('vendor', input.vendor_id);
    const category = await readCategory(input.category_id);

    const currencyId =
      currencyIdFrom(input.currency) ||
      vendor?.currency_id ||
      company().settings.currency_id;

    assertPrecision(amount, currencyId);

    const payment = paymentOf(input, date);
    const isHeldBack = Boolean(payment.payment_date) && emailsVendor(vendor);

    const data: AiRecord = {
      amount,
      currency_id: currencyId,
      date,
      vendor_id: input.vendor_id,
      category_id: input.category_id,
      client_id: client?.id,
      project_id: input.project_id,
      should_be_invoiced:
        input.billable ?? Boolean(company().mark_expenses_invoiceable),
      invoice_documents: company().invoice_expense_documents || undefined,
      uses_inclusive_taxes:
        input.tax_included ?? Boolean(company().expense_inclusive_taxes),
      ...pick(input, Object.keys(taxes)),
      ...(!isHeldBack && payment),
      public_notes: input.description,
    };

    const similar = await findSimilar(
      'expense',
      {
        vendor_id: input.vendor_id,
        amount,
        date_range: `date,${date},${date} 23:59:59`,
      },
      (expense) => {
        return (
          expense.amount === amount &&
          expense.date === date &&
          (expense.vendor_id ?? '') === (input.vendor_id ?? '')
        );
      }
    );

    const total = expenseTotal(data);

    return prepareRecord({
      type: 'expense',
      data,
      fields: [
        moneyField('amount', 'amount', amount, currencyId),
        field('taxes', t('taxes'), taxText(input)),
        field(
          'total',
          t('total'),
          total === amount ? '' : money(total, currencyId)
        ),
        dateField('date', 'date', date),
        field('vendor', t('vendor'), vendor?.name ?? ''),
        field('category', t('category'), category?.name ?? ''),
        field('client', t('client'), client?.display_name ?? ''),
        field('project', t('project'), project?.name ?? ''),
        field(
          'billable',
          t('should_be_invoiced'),
          data.should_be_invoiced ? t('yes') : ''
        ),
        field(
          'paid_date',
          t('paid_date'),
          data.payment_date ? formatDate(data.payment_date) : ''
        ),
        field(
          'payment_type',
          t('payment_type'),
          paymentTypeName(data.payment_type_id) ?? ''
        ),
        textField('transaction_reference', data.transaction_reference),
        textField('description', input.description),
      ],
      warnings: [
        isHeldBack
          ? trans('assistant_expense_unpaid', { vendor: vendor?.name })
          : undefined,
        data.should_be_invoiced &&
        client &&
        clientCurrency(client) !== currencyId
          ? trans('assistant_expense_currency', {
              client: client.display_name,
            })
          : undefined,
        similarWarning('expense', similar),
      ],
      relations: { vendor, category, client, project },
    });
  },
};

const workedTime = ({ time_date, start_time, end_time, minutes }: AiInput) => {
  if (!start_time && !end_time && !minutes) {
    if (time_date) {
      throw invalid(
        'time_date goes with the time worked: ask how long it took.'
      );
    }

    return undefined;
  }

  if (end_time && (minutes || !start_time)) {
    throw invalid('Give start_time and end_time, or minutes.');
  }

  const now = dayjs().startOf('minute');
  const date = time_date ?? now.format('YYYY-MM-DD');
  const endsNow = date === now.format('YYYY-MM-DD') && !start_time;

  const start = endsNow
    ? now.subtract(minutes, 'minute')
    : dayjs(`${date}T${start_time ?? DAY_START}`);

  const isOvernight = end_time && end_time < start_time;

  const stop = end_time
    ? dayjs(`${date}T${end_time}`).add(isOvernight ? 1 : 0, 'day')
    : now;

  const end = minutes ? start.add(minutes, 'minute') : stop;

  if (!start.isBefore(end) || end.isAfter(now)) {
    throw invalid(
      'Only time already worked can be logged, and it has to end after it begins: ask the user when it was.'
    );
  }

  if (end.diff(start, 'hour') >= 24) {
    throw invalid('That is over a day: ask when it was stopped.');
  }

  const until = end_time || minutes ? end.format('HH:mm') : t('now');

  return {
    log: [start.unix(), end.unix()],
    text: [
      formatDate(date),
      start_time
        ? `${start_time} - ${until}`
        : formatHoursMinutes(minutes * 60),
    ].join(' · '),
  };
};

const timeLogOf = (input: AiInput, worked?: { log: number[] }) => {
  if (input.start_timer) {
    return JSON.stringify([[dayjs().unix(), 0, '', true]]);
  }

  return worked
    ? JSON.stringify([[...worked.log, '', input.billable ?? true]])
    : undefined;
};

const statusFrom = async (name?: string) => {
  if (!name) {
    return undefined;
  }

  const { data } = await callTool<AiPage>(
    indexCall('task_statuses', { status: 'active', per_page: 100 })
  );

  const status = data.find((item) => simplify(item.name) === simplify(name));

  if (!status) {
    throw invalid(
      `status must be one of: ${data.map((item) => item.name).join(', ')}.`
    );
  }

  return status;
};

const personFrom = (name?: string) => {
  if (!name) {
    return undefined;
  }

  const people = (company().users ?? []).map((user) => ({
    id: user.id,
    name: `${user.first_name} ${user.last_name}`.trim(),
  }));

  const wanted = name.toLowerCase().split(' ');

  const matches = people.filter((person) => {
    const words = person.name.toLowerCase().split(' ');

    return name.toLowerCase() === 'me'
      ? person.id === userId()
      : wanted.every((word) => words.includes(word));
  });

  if (matches.length !== 1) {
    throw invalid(
      'It is not clear who to assign it to: ask for the full name.'
    );
  }

  return matches[0];
};

const assertTaskTime = (input: AiInput, hasTime: boolean) => {
  if (input.start_timer && (hasTime || input.billable === false)) {
    throw invalid('start_timer does not go with time worked or billable.');
  }

  if (input.billable === false && !hasTime) {
    throw invalid('billable is about time worked: give that too.');
  }
};

const createTask: AiChangeTool = {
  shape: {
    description: text,
    client_id: id,
    project_id: id,
    rate: positive,
    status: line,
    assigned_to: line,
    due_date: day,
    start_timer: flag,
    time_date: day,
    start_time: time,
    end_time: time,
    minutes: integerFrom(1, 1440),
    billable: flag,
  },
  required: ['description'],
  prepare: async (input) => {
    assertCanCreate('task');

    const worked = workedTime(input);

    assertTaskTime(input, Boolean(worked));

    const { description, rate, due_date, start_timer } = input;
    const { project, client } = await readProjectAndClient(input);
    const status = await statusFrom(input.status);
    const person = personFrom(input.assigned_to);

    const similar = await findSimilar(
      'task',
      {
        filter: description.split('\n')[0],
        client_status: 'uninvoiced',
        status: 'active',
      },
      (task) => {
        return (
          task.description === description &&
          (task.client_id ?? '') === (client?.id ?? '')
        );
      }
    );

    const hourlyRate =
      rate || project?.task_rate || settingOf(client, 'default_task_rate');

    return prepareRecord({
      type: 'task',
      data: {
        description,
        client_id: client?.id,
        project_id: input.project_id,
        rate,
        status_id: status?.id,
        assigned_user_id: person?.id,
        due_date,
        time_log: timeLogOf(input, worked),
      },
      fields: [
        textField('description', description),
        field('client', t('client'), client?.display_name ?? ''),
        field('project', t('project'), project?.name ?? ''),
        field('duration', t('duration'), worked?.text ?? ''),
        field(
          'timer',
          t('timer'),
          start_timer ? t('assistant_timer_starts') : ''
        ),
        field(
          'rate',
          t('rate'),
          Number(hourlyRate)
            ? money(Number(hourlyRate), clientCurrency(client))
            : '',
          { value: String(rate ?? ''), input: 'text' }
        ),
        field('status', t('status'), status?.name ?? ''),
        field('assigned_to', t('assigned_to'), person?.name ?? ''),
        dateField('due_date', 'due_date', due_date),
      ],
      warnings: [
        worked && input.billable === false
          ? (t('assistant_task_unbillable') ?? '')
          : undefined,
        person && person.id !== userId()
          ? trans('assistant_task_emails', { person: person.name })
          : undefined,
        similarWarning('task', similar),
      ],
      relations: { client, project, status },
    });
  },
};

const createProject: AiChangeTool = {
  shape: {
    name: line,
    client_id: id,
    due_date: day,
    budgeted_hours: numberFrom(0),
    task_rate: numberFrom(0),
    notes: text,
  },
  required: ['name', 'client_id'],
  prepare: async (input) => {
    assertCanCreate('project');

    const client = (await readRelated('client', input.client_id)) as Client;

    const similar = await findSimilar(
      'project',
      { client_id: client.id },
      ({ name }) => isSimilarName(name, input.name)
    );

    return prepareRecord({
      type: 'project',
      data: {
        ...pick(input, [
          'name',
          'client_id',
          'due_date',
          'budgeted_hours',
          'task_rate',
        ]),
        private_notes: input.notes,
      },
      fields: [
        textField('name', input.name),
        field('client_id', t('client'), client.display_name, {
          value: client.id,
          input: 'client',
        }),
        dateField('due_date', 'due_date', input.due_date),
        textField('budgeted_hours', input.budgeted_hours),
        moneyField(
          'task_rate',
          'task_rate',
          input.task_rate,
          clientCurrency(client)
        ),
        textField('notes', input.notes, 'private_notes'),
      ],
      warnings: [similarWarning('project', similar)],
      relations: { client },
    });
  },
};

export const RECORD_CHANGES: Record<string, AiChangeTool> = {
  create_client: createContact('client'),
  create_vendor: createContact('vendor'),
  create_product: createProduct,
  create_expense: createExpense,
  create_task: createTask,
  create_project: createProject,
};
