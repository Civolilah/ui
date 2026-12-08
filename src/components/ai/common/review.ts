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
import { groupBy, orderBy, sumBy, uniq } from 'lodash';
import { endpoint, isHosted, trans } from '$app/common/helpers';
import { freePlan } from '$app/common/guards/guards/free-plan';
import { request } from '$app/common/helpers/request';
import { Permissions } from '$app/common/hooks/permissions/useHasPermission';
import { AiAnswerRow, AiRecordType } from '$app/common/interfaces/ai';
import { BankAccount } from '$app/common/interfaces/bank-accounts';
import { ClientContact } from '$app/common/interfaces/client-contact';
import { Task } from '$app/common/interfaces/task';
import { callTool } from '$app/common/queries/ai';
import { isTaskRunning } from '$app/pages/tasks/common/helpers/calculate-entity-state';
import { parseTimeLog } from '$app/pages/tasks/common/helpers/calculate-time';
import { isModuleOn } from './changes/change';
import { can, company, isAdmin, money, today } from './context';
import { AiTool, indexCall } from './reads';
import { AiRecord, currencyIdOf, inParallel, pathOf, RECORDS } from './records';
import { AiPage, toAnswer } from './results';
import { readGateways } from './settings';

type Section = 'money' | 'setup' | 'housekeeping' | 'helps';

interface Finding {
  id: string;
  section: Section;
  count?: number;
  values?: Record<string, string | number>;
  isCountedWhy?: boolean;
  amount?: string;
  path?: string;
  action?: AiAnswerRow['action'];
  isPartial?: boolean;
}

interface Check {
  id: string;
  section: Section;
  type: AiRecordType | 'credit';
  query: Record<string, unknown>;
  counts?: (record: AiRecord) => boolean;
}

const REVIEWED_RECORDS = 100;
const LISTED_RECORDS = 25;
const REGULAR_INVOICES = 10;
const ALIKE_MONTHS = 3;
const SUGGESTIONS = 3;

const day = (amount: number, unit: 'day' | 'month' = 'day') => {
  return dayjs(today()).add(amount, unit).format('YYYY-MM-DD');
};

const between = (column: string, from: string, to: string) => {
  return `${column},${from},${to} 23:59:59`;
};

const canSee = (type: Check['type']) => {
  return (
    can(`view_${type}` as Permissions) &&
    (type === 'credit' || isModuleOn(type))
  );
};

const toolOf = (type: Check['type']) => {
  return type === 'credit' ? 'credits' : RECORDS[type].tool;
};

const recordPath = (type: Check['type'], id: string) => {
  return type === 'credit' ? `/credits/${id}/edit` : pathOf(type, id);
};

const owes = ({ client }: AiRecord) => {
  return Boolean(client && !client.is_deleted && client.balance > 0);
};

const hasNoEmail = ({ contacts }: AiRecord) => {
  return !contacts.some(({ email }: ClientContact) => email?.trim());
};

const isForgotten = (task: AiRecord) => {
  const log = parseTimeLog(task.time_log);

  return (
    Boolean(task.client_id) &&
    log.length > 0 &&
    !isTaskRunning(task as Task) &&
    log.every(([, end]) => end < dayjs().subtract(7, 'day').unix())
  );
};

const checks = (): Check[] => {
  const untilLastWeek = between('date', '2000-01-01', day(-7));

  return [
    {
      id: 'overdue_invoices',
      section: 'money',
      type: 'invoice',
      query: { overdue: true, sort: 'due_date|asc' },
    },
    {
      id: 'failed_payments',
      section: 'money',
      type: 'payment',
      query: {
        client_status: 'failed',
        status: 'active,archived,deleted',
        date_range: between('date', day(-30), today()),
      },
      counts: owes,
    },
    {
      id: 'old_drafts',
      section: 'money',
      type: 'invoice',
      query: { client_status: 'draft', date_range: untilLastWeek },
    },
    {
      id: 'uninvoiced_expenses',
      section: 'money',
      type: 'expense',
      query: { client_status: 'pending', date_range: untilLastWeek },
      counts: ({ client_id }) => Boolean(client_id),
    },
    {
      id: 'expiring_quotes',
      section: 'money',
      type: 'quote',
      query: {
        client_status: 'sent',
        date_range: between('due_date', today(), day(7)),
      },
    },
    {
      id: 'uninvoiced_tasks',
      section: 'housekeeping',
      type: 'task',
      query: { client_status: 'uninvoiced' },
      counts: isForgotten,
    },
    {
      id: 'unapplied_payments',
      section: 'housekeeping',
      type: 'payment',
      query: { client_status: 'partially_unapplied' },
      counts: (payment) => payment.status_id === '4' && owes(payment),
    },
    {
      id: 'unused_credits',
      section: 'housekeeping',
      type: 'credit',
      query: { client_status: 'sent,partial', include: 'client' },
      counts: (credit) => credit.balance > 0 && owes(credit),
    },
    {
      id: 'clients_without_email',
      section: 'housekeeping',
      type: 'client',
      query: { balance: 'gt:0', sort: 'balance|desc' },
      counts: hasNoEmail,
    },
    {
      id: 'paused_recurring',
      section: 'housekeeping',
      type: 'recurring_invoice',
      query: { client_status: 'paused' },
    },
    {
      id: 'ending_recurring',
      section: 'housekeeping',
      type: 'recurring_invoice',
      query: { client_status: 'active' },
      counts: ({ remaining_cycles }) => remaining_cycles === 1,
    },
    {
      id: 'expired_quotes',
      section: 'housekeeping',
      type: 'quote',
      query: {
        client_status: 'expired',
        date_range: between('due_date', day(-60), day(-1)),
      },
    },
  ];
};

const amountOf = (type: Check['type'], records: AiRecord[]) => {
  if (!['invoice', 'quote', 'expense'].includes(type)) {
    return undefined;
  }

  const recordType = type as AiRecordType;
  const groups = groupBy(records, (record) => currencyIdOf(recordType, record));

  return Object.entries(groups)
    .map(([currencyId, group]) => {
      return money(
        sumBy(group, (record) => RECORDS[recordType].amount?.(record) ?? 0),
        currencyId
      );
    })
    .join(', ');
};

const runCheck = async ({
  id,
  section,
  type,
  query,
  counts,
}: Check): Promise<Finding> => {
  const { data, meta } = await callTool<AiPage>(
    indexCall(toolOf(type), {
      status: 'active',
      filter_deleted_clients: type === 'client' ? undefined : true,
      per_page: counts ? REVIEWED_RECORDS : LISTED_RECORDS,
      include: type === 'credit' ? undefined : RECORDS[type].include,
      ...query,
    })
  );

  const found = counts ? data.filter(counts) : data;
  const { total } = meta.pagination;
  const isWhole = total <= data.length;

  return {
    id,
    section,
    count: counts ? found.length : total,
    amount: isWhole ? amountOf(type, found) : undefined,
    path:
      isWhole && found.length === 1
        ? recordPath(type, found[0].id)
        : `/${toolOf(type)}`,
    isPartial: Boolean(counts) && !isWhole,
  };
};

const hasReminders = () => {
  const { settings } = company();

  return (
    settings.send_reminders !== false &&
    !(isHosted() && freePlan()) &&
    [
      settings.enable_reminder1,
      settings.enable_reminder2,
      settings.enable_reminder3,
      settings.enable_reminder_endless,
    ].some(Boolean)
  );
};

const readBrokenBanks = async () => {
  const response = await request(
    'GET',
    endpoint('/api/v1/bank_integrations?status=active&per_page=100'),
    undefined,
    { skipIntercept: true }
  );

  return (response.data.data as BankAccount[]).filter(
    ({ disabled_upstream }) => disabled_upstream
  ).length;
};

const setUp = (id: string, path: string, count?: number): Finding => {
  return {
    id,
    section: 'setup',
    count,
    path,
    action: { label: t('assistant_fix_set_up') },
  };
};

const reviewSetup = async (hasOverdue: boolean): Promise<Finding[]> => {
  const { settings, calculate_taxes } = company();
  const details = '/settings/company_details';
  const gateways = await readGateways();
  const brokenBanks = await readBrokenBanks();
  const chargesTax = calculate_taxes || Boolean(settings.tax_name1);

  const problems: [boolean, Finding][] = [
    [!gateways.length, setUp('online_payments', '/settings/online_payments')],
    [
      gateways.length > 0 && gateways.every(({ test_mode }) => test_mode),
      setUp('test_payments', '/settings/online_payments'),
    ],
    [
      hasOverdue && !hasReminders(),
      setUp('reminders_off', '/settings/templates_and_reminders'),
    ],
    [
      brokenBanks > 0,
      setUp('bank_connections', '/settings/bank_accounts', brokenBanks),
    ],
    [!settings.company_logo, setUp('logo', `${details}/logo`)],
    [
      !settings.address1 && !settings.city,
      setUp('address', `${details}/address`),
    ],
    [
      chargesTax && !settings.vat_number && !settings.id_number,
      setUp('tax_number', details),
    ],
  ];

  return problems.flatMap(([applies, finding]) => (applies ? finding : []));
};

const rowOf = ({
  id,
  section,
  count,
  values,
  isCountedWhy,
  amount,
  path,
  action,
}: Finding): AiAnswerRow => {
  const key = `assistant_finding_${id}`;
  const suffix = count === 1 ? '_one' : '_many';
  const isCounted = count !== undefined && section !== 'helps';

  return {
    group: t(`assistant_findings_${section}`) ?? '',
    label: trans(`${key}${isCounted ? suffix : ''}`, { count }),
    detail: trans(`${key}_why${isCountedWhy ? suffix : ''}`, {
      count,
      ...values,
    }),
    value: amount,
    path,
    action,
  };
};

const toFindings = (
  entity: string,
  findings: Finding[],
  title: string,
  note?: string
) => {
  return toAnswer(
    entity,
    { title, rows: findings.map(rowOf), note },
    findings.map((finding) => ({
      check: finding.id,
      count: finding.count,
      amount: finding.amount,
      ...(finding.isPartial && { at_least: true }),
    })),
    { note: findings.length ? undefined : 'Nothing was found.' }
  );
};

const reviewAccount: AiTool = {
  shape: {},
  run: async () => {
    const applicable = checks().filter(({ type }) => canSee(type));

    const results = await inParallel(applicable, (check) =>
      runCheck(check).catch(() => undefined)
    );

    const checked = results.flatMap((finding) => finding ?? []);
    const found = checked.filter(({ count }) => count);
    const overdue = found.find(({ id }) => id === 'overdue_invoices');

    if (overdue && can('edit_invoice')) {
      overdue.action = {
        label: t('assistant_fix_remind'),
        prompt: t('assistant_fix_remind_text') ?? '',
      };
    }

    const setup =
      isAdmin() && canSee('invoice')
        ? await reviewSetup(Boolean(overdue)).catch(() => [])
        : [];

    const findings = [
      ...found.filter(({ section }) => section === 'money'),
      ...setup,
      ...found.filter(({ section }) => section === 'housekeeping'),
    ];

    const passed = checked.filter(({ count, isPartial }) => {
      return !count && !isPartial;
    }).length;

    return toFindings(
      'review',
      findings,
      findings.length
        ? trans(
            `assistant_review_found_${findings.length === 1 ? 'one' : 'many'}`,
            { count: findings.length }
          )
        : (t('assistant_review_clear') ?? ''),
      passed
        ? trans(`assistant_review_passed_${passed === 1 ? 'one' : 'many'}`, {
            count: passed,
          })
        : undefined
    );
  },
};

const countOf = async (tool: string, query: Record<string, unknown>) => {
  const { meta } = await callTool<AiPage>(
    indexCall(tool, { per_page: 1, ...query })
  );

  return meta.pagination.total;
};

const billedAlike = async () => {
  const { data } = await callTool<AiPage>(
    indexCall('invoices', {
      status: 'active,archived',
      client_status: 'paid,unpaid',
      filter_deleted_clients: true,
      date_range: between('date', day(-6, 'month'), today()),
      sort: 'date|desc',
      include: 'client',
      per_page: REVIEWED_RECORDS,
    })
  );

  const groups = Object.values(
    groupBy(
      data.filter(({ recurring_id }) => !recurring_id),
      ({ client_id, amount }) => `${client_id}:${amount}`
    )
  ).map(([first, ...rest]) => ({
    client: first.client,
    months: uniq([first, ...rest].map(({ date }) => date.slice(0, 7))).length,
  }));

  const [best] = orderBy(groups, 'months', 'desc');

  if (!best || best.months < ALIKE_MONTHS) {
    return undefined;
  }

  const schedules = await countOf('recurring_invoices', {
    client_id: best.client.id,
    client_status: 'active,paused',
    status: 'active',
  });

  return schedules ? undefined : best;
};

const EVER = { status: 'active,archived,deleted' };

const suggestions: (() => Promise<Finding | undefined>)[] = [
  async () => {
    if (!isAdmin() || (await readGateways()).length) {
      return undefined;
    }

    const count = await countOf('invoices', {
      client_status: 'paid,unpaid',
      date_range: between('date', day(-3, 'month'), today()),
    });

    return count >= REGULAR_INVOICES
      ? {
          ...setUp('use_online_payments', '/settings/online_payments', count),
          section: 'helps',
        }
      : undefined;
  },
  async () => {
    if (!isAdmin() || hasReminders()) {
      return undefined;
    }

    const count = await countOf('invoices', {
      overdue: true,
      status: 'active',
      filter_deleted_clients: true,
    });

    return count
      ? {
          ...setUp('use_reminders', '/settings/templates_and_reminders', count),
          section: 'helps',
          isCountedWhy: true,
        }
      : undefined;
  },
  async () => {
    if (!isModuleOn('recurring_invoice') || !can('create_recurring_invoice')) {
      return undefined;
    }

    const alike = await billedAlike();

    return alike
      ? {
          id: 'use_recurring',
          section: 'helps',
          count: alike.months,
          values: { client: alike.client.display_name },
          action: {
            label: t('assistant_fix_set_up'),
            prompt: trans('assistant_fix_recurring', {
              client: alike.client.display_name,
            }),
          },
        }
      : undefined;
  },
  async () => {
    if (!isModuleOn('expense') || !can('create_expense')) {
      return undefined;
    }

    const count = await countOf('invoices', {
      client_status: 'paid,unpaid',
      date_range: between('date', day(-3, 'month'), today()),
    });

    return count >= REGULAR_INVOICES && !(await countOf('expenses', EVER))
      ? {
          ...setUp('use_expenses', '/expenses/create', count),
          section: 'helps',
        }
      : undefined;
  },
  async () => {
    if (!isModuleOn('task') || !canSee('project') || !can('create_task')) {
      return undefined;
    }

    const count = await countOf('projects', { status: 'active' });

    return count && !(await countOf('tasks', EVER))
      ? {
          ...setUp('use_tasks', '/tasks/create', count),
          section: 'helps',
          isCountedWhy: true,
        }
      : undefined;
  },
  async () => {
    if (!isModuleOn('quote') || !can('create_quote')) {
      return undefined;
    }

    const count = await countOf('invoices', {
      client_status: 'cancelled',
      date_range: between('date', day(-6, 'month'), today()),
    });

    return count > 1 && !(await countOf('quotes', EVER))
      ? { ...setUp('use_quotes', '/quotes/create', count), section: 'helps' }
      : undefined;
  },
];

const featureUsage: AiTool = {
  shape: {},
  run: async () => {
    const results = canSee('invoice')
      ? await inParallel(suggestions, (suggest) =>
          suggest().catch(() => undefined)
        )
      : [];

    const found = results
      .flatMap((finding) => finding ?? [])
      .slice(0, SUGGESTIONS);

    return toFindings(
      'suggestions',
      found,
      t(found.length ? 'assistant_findings_helps' : 'assistant_usage_none') ??
        '',
      found.length ? undefined : (t('assistant_usage_none_why') ?? '')
    );
  },
};

export const REVIEWS: Record<string, AiTool> = {
  review_account: reviewAccount,
  feature_usage: featureUsage,
};
