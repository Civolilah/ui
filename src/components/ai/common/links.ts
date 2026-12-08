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
import { orderBy, sumBy, uniqBy } from 'lodash';
import { ModuleBitmask } from '$app/common/enums/module-bitmask';
import { endpoint } from '$app/common/helpers';
import { request } from '$app/common/helpers/request';
import { Permissions } from '$app/common/hooks/permissions/useHasPermission';
import { AiAnswerRow } from '$app/common/interfaces/ai';
import { SearchRecord, SearchResponse } from '$app/common/interfaces/search';
import { AiError } from '$app/common/queries/ai';
import { can, isAdmin, isEnabled } from './context';
import { line, oneOf } from './input';
import { AiTool } from './reads';
import { toAnswer } from './results';

interface Screen {
  path?: string;
  entity?: string;
  permission?: Permissions;
  module?: ModuleBitmask;
}

const FOUND_SETTINGS = 3;
const SHORTEST_WORD = 3;

const LINK_NOTE =
  'The user opens it with a click: never say that it was opened.';

const SCREENS: Record<string, Screen> = {
  dashboard: { permission: 'view_dashboard' },
  clients: { entity: 'client' },
  products: { entity: 'product' },
  invoices: { entity: 'invoice', module: ModuleBitmask.Invoices },
  recurring_invoices: {
    entity: 'recurring_invoice',
    module: ModuleBitmask.RecurringInvoices,
  },
  payments: { entity: 'payment' },
  quotes: { entity: 'quote', module: ModuleBitmask.Quotes },
  credits: { entity: 'credit', module: ModuleBitmask.Credits },
  projects: { entity: 'project', module: ModuleBitmask.Projects },
  tasks: { entity: 'task', module: ModuleBitmask.Tasks },
  vendors: { entity: 'vendor', module: ModuleBitmask.Vendors },
  purchase_orders: {
    entity: 'purchase_order',
    module: ModuleBitmask.PurchaseOrders,
  },
  expenses: { entity: 'expense', module: ModuleBitmask.Expenses },
  recurring_expenses: {
    entity: 'recurring_expense',
    module: ModuleBitmask.RecurringExpenses,
  },
  transactions: {
    entity: 'bank_transaction',
    module: ModuleBitmask.Transactions,
  },
  documents: {},
  reports: { permission: 'view_reports' },
  activity: { path: '/dashboard', permission: 'view_dashboard' },
  outbox: {},
  settings: {},
};

const MISSING: Record<string, string> = {
  documents:
    'This app has no screen for all documents: they are on the Documents tab of each record.',
  outbox:
    'This app has no outbox: every change is saved on the server at once.',
};

const toLinks = (rows: AiAnswerRow[], note = '') => {
  return toAnswer(
    'links',
    { rows },
    rows.map(({ label, detail }) => ({ link: label, where: detail })),
    { note: `${LINK_NOTE} ${note}` }
  );
};

const settingsPath = () => {
  return isAdmin() ? '/settings/company_details' : '/settings/user_details';
};

const isAllowed = ({ entity, permission }: Screen) => {
  return entity
    ? ['view', 'create', 'edit'].some((action) =>
        can(`${action}_${entity}` as Permissions)
      )
    : !permission || can(permission);
};

const openScreen: AiTool = {
  shape: { screen: oneOf(Object.keys(SCREENS)) },
  required: ['screen'],
  run: ({ screen }) => {
    const gate = SCREENS[screen];

    if (MISSING[screen]) {
      throw new AiError('invalid', MISSING[screen]);
    }

    if (gate.module && !isEnabled(gate.module)) {
      if (!isAdmin()) {
        throw new AiError('invalid', 'An admin has turned this off.');
      }

      return toLinks(
        [
          {
            label: t('enabled_modules'),
            path: '/settings/account_management/enabled_modules',
          },
        ],
        'It is turned off for this company: it can be turned on there.'
      );
    }

    if (!isAllowed(gate)) {
      throw new AiError('invalid', 'The user is not allowed to see it.');
    }

    return toLinks([
      {
        label: t(screen),
        path:
          gate.path ?? (screen === 'settings' ? settingsPath() : `/${screen}`),
      },
    ]);
  },
};

const wordsOf = (text: string) => {
  return text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word.length >= SHORTEST_WORD)
    .map((word) => word.replace(/s$/, ''));
};

const matchSettings = (settings: SearchRecord[], query: string) => {
  const entries = settings.map((setting) => ({
    setting,
    words: wordsOf(
      `${setting.name} ${setting.heading} ${setting.keywords ?? ''}`
    ),
  }));

  const wanted = wordsOf(query).map((word) => {
    const found = entries.filter(({ words }) => {
      return words.some((item) => item.startsWith(word));
    });

    return { found, weight: 1 / found.length };
  });

  const scored = entries.map((entry) => ({
    setting: entry.setting,
    score: sumBy(wanted, ({ found, weight }) => {
      return found.includes(entry) ? weight : 0;
    }),
  }));

  return uniqBy(
    orderBy(
      scored.filter(({ score }) => score > 0),
      'score',
      'desc'
    ).map(({ setting }) => setting),
    'path'
  ).slice(0, FOUND_SETTINGS);
};

const findSetting: AiTool = {
  shape: { query: line },
  required: ['query'],
  run: async ({ query }) => {
    const { data } = await request(
      'POST',
      endpoint('/api/v1/search?search=:query', {
        query: encodeURIComponent(query),
      }),
      undefined,
      { skipIntercept: true }
    );

    const found = matchSettings((data as SearchResponse).settings, query);

    if (!found.length) {
      return toLinks(
        [{ label: t('settings'), path: settingsPath() }],
        'No setting was found by that name: try one other word once. Some settings are only for admins.'
      );
    }

    return toLinks(
      found.map(({ name, heading, path }) => ({
        label: name,
        detail: heading === name ? t('settings') : heading,
        path,
      }))
    );
  },
};

const buildReport: AiTool = {
  run: () => {
    if (!can('view_reports')) {
      throw new AiError('invalid', 'The user is not allowed to see reports.');
    }

    return toLinks(
      [{ label: t('reports'), path: '/reports' }],
      'This app can not run a report in the chat yet: say so, and that the report can be run there.'
    );
  },
};

export const LINKS: Record<string, AiTool> = {
  open_screen: openScreen,
  find_setting: findSetting,
  build_report: buildReport,
};
