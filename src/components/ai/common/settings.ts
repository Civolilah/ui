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
import { range, uniqBy } from 'lodash';
import { ModuleBitmask } from '$app/common/enums/module-bitmask';
import { endpoint } from '$app/common/helpers';
import { extractTextFromHTML } from '$app/common/helpers/html-string';
import { request } from '$app/common/helpers/request';
import { CompanyGateway } from '$app/common/interfaces/company-gateway';
import { AiError } from '$app/common/queries/ai';
import {
  company,
  formatDate,
  isAdmin,
  isEnabled,
  money,
  paymentTypeName,
  statics,
} from './context';
import { listOf, oneOf } from './input';
import { AiTool } from './reads';
import { AiRecord, clean } from './records';
import { toAnswer } from './results';

interface Setting {
  label: string;
  path: string;
  value?: string;
  isPrivate?: boolean;
}

type Topic = () => Setting[] | Promise<Setting[]>;

const PAYMENTS = '/settings/online_payments';
const DEFAULTS = '/settings/company_details/defaults';
const WORKFLOW = '/settings/workflow_settings';
const NUMBERS = '/settings/generated_numbers';
const REMINDERS = '/settings/templates_and_reminders';
const TAXES = '/settings/tax_settings';
const LOCALIZATION = '/settings/localization';
const PORTAL = '/settings/client_portal';
const AUTHORIZATION = '/settings/client_portal/authorization';
const EMAILS = '/settings/email_settings';

const MONTHS = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
];

const settings = (): AiRecord => {
  return company().settings;
};

const setting = (label: string, path: string, value?: string): Setting => {
  return { label: t(label), path, value };
};

const state = (isOn: unknown) => {
  return t(isOn ? 'enabled' : 'disabled');
};

const toggle = (label: string, path: string, key: string, unset = false) => {
  return setting(label, path, state(settings()[key] ?? unset));
};

const wording = (key: string): Setting => {
  return {
    label: t(key),
    path: DEFAULTS,
    value: extractTextFromHTML(settings()[key] ?? '').trim(),
    isPrivate: true,
  };
};

const terms = (key: string) => {
  const days = settings()[key];

  if (days === undefined || days === null || days === '') {
    return '';
  }

  return Number(days) ? `${days} ${t('days')}` : t('due_on_receipt');
};

const quoteValidity = () => {
  return setting('quote_valid_until', PAYMENTS, terms('valid_until'));
};

const onlyWithQuotes = (items: Setting[]) => {
  return isEnabled(ModuleBitmask.Quotes) ? items : [];
};

const reminder = (label: string, keys: Record<string, string>) => {
  const values = settings();

  const details = [
    t('enabled'),
    values[keys.days] && `${values[keys.days]} ${t('days')}`,
    values[keys.schedule] && t(values[keys.schedule]),
    values[keys.amount] &&
      `${t('late_fee_amount')} ${money(Number(values[keys.amount]))}`,
    values[keys.percent] &&
      `${t('late_fee_percent')} ${Number(values[keys.percent])}%`,
  ];

  return setting(
    label,
    REMINDERS,
    values.send_reminders !== false && values[keys.enabled]
      ? details.filter(Boolean).join(' · ')
      : t('off')
  );
};

const quoteReminder = () => {
  return reminder('quote_reminder1', {
    enabled: 'enable_quote_reminder1',
    days: 'quote_num_days_reminder1',
    schedule: 'quote_schedule_reminder1',
    amount: 'quote_late_fee_amount1',
    percent: 'quote_late_fee_percent1',
  });
};

const sendTime = () => {
  const hour = Number(settings().entity_send_time ?? 0);

  return setting(
    'send_time',
    EMAILS,
    hour ? `${String(hour).padStart(2, '0')}:00` : undefined
  );
};

export const readGateways = async (): Promise<CompanyGateway[]> => {
  const response = await request(
    'GET',
    endpoint('/api/v1/company_gateways?status=active&per_page=100'),
    undefined,
    { skipIntercept: true }
  );

  return response.data.data;
};

const numberOf = (entity: 'invoice' | 'quote') => {
  const path = `${NUMBERS}/${entity}s`;
  const values = settings();
  const isShared = entity === 'quote' && values.shared_invoice_quote_counter;

  return [
    setting(
      `${entity}_number_pattern`,
      path,
      values[`${entity}_number_pattern`] ?? ''
    ),
    setting(
      `${entity}_number_counter`,
      path,
      isShared ? undefined : String(values[`${entity}_number_counter`] ?? 1)
    ),
  ];
};

const numbering: Topic = () => {
  const values = settings();
  const frequency = Number(values.reset_counter_frequency_id ?? 0);

  return [
    ...numberOf('invoice'),
    ...onlyWithQuotes(numberOf('quote')),
    setting(
      'number_padding',
      NUMBERS,
      '1'.padStart(Number(values.counter_padding ?? 4), '0')
    ),
    setting(
      'generate_number',
      NUMBERS,
      t(values.counter_number_applied || 'when_saved')
    ),
    setting(
      'reset_counter',
      NUMBERS,
      frequency && values.reset_counter_date
        ? `${t('enabled')} · ${formatDate(values.reset_counter_date)}`
        : t('never')
    ),
  ];
};

const onlinePayments: Topic = async () => {
  const gateways = await readGateways();
  const values = settings();
  const autoBill = values.auto_bill || 'off';
  const charges = autoBill !== 'off' || values.auto_bill_standard_invoices;

  return [
    setting('online_payments', PAYMENTS, state(gateways.length)),
    setting('auto_bill_recurring_invoices', PAYMENTS, t(autoBill)),
    toggle(
      'auto_bill_standard_invoices',
      PAYMENTS,
      'auto_bill_standard_invoices'
    ),
    setting(
      'auto_bill_on',
      PAYMENTS,
      charges ? t(values.auto_bill_date || 'on_send_date') : undefined
    ),
    toggle('client_initiated_payments', PAYMENTS, 'client_initiated_payments'),
    toggle(
      'allow_under_payment',
      PAYMENTS,
      'client_portal_allow_under_payment'
    ),
    toggle('allow_over_payment', PAYMENTS, 'client_portal_allow_over_payment'),
    setting(
      'payment_type',
      PAYMENTS,
      paymentTypeName(values.payment_type_id) ?? ''
    ),
  ];
};

const taxes: Topic = () => {
  const { calculate_taxes, enabled_tax_rates, enabled_item_tax_rates } =
    company();

  const itemRates = setting(
    'invoice_item_tax_rates',
    TAXES,
    enabled_item_tax_rates ? String(enabled_item_tax_rates) : t('off')
  );

  if (calculate_taxes) {
    return [setting('calculate_taxes', TAXES, t('enabled')), itemRates];
  }

  const values = settings();

  const defaults = range(
    1,
    (enabled_tax_rates || enabled_item_tax_rates) + 1
  ).map((index) =>
    setting(
      'default_tax_rate',
      TAXES,
      values[`tax_name${index}`]
        ? `${values[`tax_name${index}`]} ${values[`tax_rate${index}`]}%`
        : ''
    )
  );

  return [
    ...defaults,
    setting(
      'inclusive_taxes',
      TAXES,
      defaults.length
        ? t(values.inclusive_taxes ? 'inclusive' : 'exclusive')
        : undefined
    ),
    setting(
      'invoice_tax_rates',
      TAXES,
      enabled_tax_rates ? String(enabled_tax_rates) : t('off')
    ),
    itemRates,
  ];
};

const localization: Topic = () => {
  const { currencies, languages, timezones, date_formats } = statics();
  const values = settings();
  const month = MONTHS[Number(company().first_month_of_year || 1) - 1];

  const nameOf = (items: { id: string; name: string }[], key: string) => {
    return items.find(({ id }) => id === values[key])?.name ?? '';
  };

  return [
    setting('currency', LOCALIZATION, nameOf(currencies, 'currency_id')),
    setting('language', LOCALIZATION, nameOf(languages, 'language_id')),
    setting('timezone', LOCALIZATION, nameOf(timezones, 'timezone_id')),
    setting(
      'date_format',
      LOCALIZATION,
      date_formats.find(({ id }) => id === values.date_format_id)
        ?.format_moment ?? ''
    ),
    setting('first_month_of_the_year', LOCALIZATION, t(month)),
  ];
};

const TOPICS: Record<string, Topic> = {
  payment_terms: () => [
    setting('payment_terms', PAYMENTS, terms('payment_terms')),
    ...onlyWithQuotes([quoteValidity()]),
  ],
  invoices: () => [
    wording('invoice_terms'),
    wording('invoice_footer'),
    setting('lock_invoices', WORKFLOW, t(settings().lock_invoices || 'off')),
    toggle('auto_email_invoice', WORKFLOW, 'auto_email_invoice', true),
    toggle('auto_archive_invoice', WORKFLOW, 'auto_archive_invoice'),
  ],
  quotes: () =>
    onlyWithQuotes([
      quoteValidity(),
      wording('quote_terms'),
      wording('quote_footer'),
      toggle('auto_convert_quote', WORKFLOW, 'auto_convert_quote', true),
      toggle('auto_archive_quote', WORKFLOW, 'auto_archive_quote'),
      quoteReminder(),
    ]),
  numbering,
  reminders: () => [
    ...['first_reminder', 'second_reminder', 'third_reminder'].map(
      (label, index) =>
        reminder(label, {
          enabled: `enable_reminder${index + 1}`,
          days: `num_days_reminder${index + 1}`,
          schedule: `schedule_reminder${index + 1}`,
          amount: `late_fee_amount${index + 1}`,
          percent: `late_fee_percent${index + 1}`,
        })
    ),
    reminder('endless_reminder', { enabled: 'enable_reminder_endless' }),
    ...onlyWithQuotes([quoteReminder()]),
    sendTime(),
  ],
  online_payments: onlinePayments,
  taxes,
  localization,
  client_portal: () => [
    toggle('client_portal', PORTAL, 'enable_client_portal', true),
    toggle('client_document_upload', PORTAL, 'client_portal_enable_uploads'),
    toggle(
      'enable_portal_password',
      AUTHORIZATION,
      'enable_client_portal_password'
    ),
    ...[
      'show_accept_invoice_terms',
      'require_invoice_signature',
      'show_accept_quote_terms',
      'require_quote_signature',
    ].map((key) => toggle(key, AUTHORIZATION, key)),
  ],
  emails: () => [
    toggle('attach_pdf', EMAILS, 'pdf_email_attachment'),
    toggle('attach_documents', EMAILS, 'document_email_attachment'),
    toggle(
      'online_payment_email',
      PAYMENTS,
      'client_online_payment_notification',
      true
    ),
    toggle(
      'manual_payment_email',
      PAYMENTS,
      'client_manual_payment_notification',
      true
    ),
    toggle('mark_paid_payment_email', PAYMENTS, 'send_email_on_mark_paid'),
    sendTime(),
  ],
};

export const getSettings: AiTool = {
  shape: { topics: listOf(oneOf(Object.keys(TOPICS)), 10) },
  required: ['topics'],
  run: async ({ topics }) => {
    if (!isAdmin()) {
      throw new AiError(
        'invalid',
        'Only an admin or the owner of this company can have its settings read here.'
      );
    }

    const read = await Promise.all(
      (topics as string[]).map((topic) => TOPICS[topic]())
    );

    const found = uniqBy(
      read.flat().filter(({ value }) => value !== undefined),
      ({ label, value }) => `${label}:${value}`
    );

    if (!found.length) {
      throw new AiError(
        'invalid',
        'That part of the app is turned off for this company.'
      );
    }

    return toAnswer(
      'settings',
      {
        rows: found.map(({ label, path, value }) => ({
          label,
          path,
          value: value || (t('assistant_not_set') ?? ''),
        })),
      },
      found.map(({ label, value, isPrivate }) => ({
        setting: label,
        value:
          value && isPrivate
            ? "Set; its text is only on the user's screen."
            : clean(value) || 'Not set',
      }))
    );
  },
};
