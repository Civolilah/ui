import { createElement, type ReactNode } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { Client } from '$app/common/interfaces/client';
import type { Company } from '$app/common/interfaces/company.interface';
import type { GroupSettings } from '$app/common/interfaces/group-settings';
import type { Invoice } from '$app/common/interfaces/invoice';
import type { Project } from '$app/common/interfaces/project';
import type { Task } from '$app/common/interfaces/task';

const mocks = vi.hoisted(() => ({
  company: {
    id: 'company-1',
    enabled_tax_rates: 0,
    settings: {
      default_task_rate: 50,
    },
  } as unknown as Company,
  groupSettings: [] as GroupSettings[],
  blankInvoice: { line_items: [] } as unknown as Invoice,
  blankTask: {
    id: '',
    client_id: '',
    project_id: '',
    description: '',
    rate: 0,
    is_date_based: true,
    time_log: '[]',
  } as unknown as Task,
  setInvoice: vi.fn(),
  navigate: vi.fn(),
  request: vi.fn(),
  clientFind: vi.fn(),
  fetchQuery: vi.fn(),
}));

vi.mock('jotai', async (importOriginal) => ({
  ...(await importOriginal<typeof import('jotai')>()),
  useSetAtom: () => mocks.setInvoice,
}));

vi.mock('@tanstack/react-query', () => ({
  useQueryClient: () => ({
    fetchQuery: (opts: { queryFn: () => Promise<unknown> }) =>
      mocks.fetchQuery(opts),
  }),
}));

vi.mock('react-router-dom', () => ({
  useNavigate: () => mocks.navigate,
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => [(key: string) => key],
}));

vi.mock('$app/common/colors', () => ({
  useColorScheme: () => ({ $0: 'light', $1: '#fff', $3: '#000', $5: '#ccc' }),
}));

vi.mock('$app/common/helpers', () => ({
  endpoint: (path: string, params?: Record<string, string>) => {
    if (!params) return path;
    return Object.entries(params).reduce(
      (acc, [k, v]) => acc.replace(`:${k}`, v),
      path
    );
  },
}));

vi.mock('$app/common/helpers/route', () => ({
  route: (path: string) => path,
}));

vi.mock('$app/common/helpers/request', () => ({
  request: (...args: unknown[]) => mocks.request(...args),
}));

vi.mock('$app/common/helpers/toast/toast', () => ({
  toast: {
    processing: vi.fn(),
    success: vi.fn(),
    error: vi.fn(),
    dismiss: vi.fn(),
  },
}));

vi.mock('$app/common/hooks/useRefetch', () => ({
  $refetch: vi.fn(),
}));

vi.mock('$app/common/hooks/useInvoiceEditor', () => ({
  useInvoiceEditorPaths: () => ({ create: '/invoices/create' }),
}));

vi.mock('$app/common/hooks/useCurrentCompany', () => ({
  useCurrentCompany: () => mocks.company,
}));

vi.mock('$app/common/hooks/useCompanyTimeFormat', () => ({
  useCompanyTimeFormat: () => ({ timeFormat: 'HH:mm' }),
}));

vi.mock('$app/common/hooks/useCurrentCompanyDateFormats', () => ({
  useCurrentCompanyDateFormats: () => ({ dateFormat: 'YYYY-MM-DD' }),
}));

vi.mock('$app/common/hooks/useGetCurrencySeparators', () => ({
  useGetCurrencySeparators: () => async () => ({}),
}));

vi.mock('$app/common/hooks/useNumericFormatter', () => ({
  useNumericFormatter: () => (value: string) => value,
}));

vi.mock('$app/common/hooks/useUserNumberPrecision', () => ({
  useUserNumberPrecision: () => 2,
}));

vi.mock(
  '$app/pages/clients/common/hooks/useResolveDateAndTimeClientFormat',
  () => ({
    useResolveDateAndTimeClientFormat: () => async () => ({}),
  })
);

vi.mock('$app/common/hooks/clients/useClientResolver', () => ({
  useClientResolver: () => ({
    find: (id: string) => mocks.clientFind(id),
  }),
}));

vi.mock('$app/common/queries/invoices', () => ({
  useBlankInvoiceQuery: () => ({ data: mocks.blankInvoice }),
}));

vi.mock('$app/common/queries/group-settings', () => ({
  useGroupSettingsQuery: () => ({ data: mocks.groupSettings }),
}));

vi.mock('$app/common/queries/tasks', () => ({
  useBlankTaskQuery: () => ({ data: mocks.blankTask }),
  useTasksQuery: () => ({ data: { data: [] } }),
}));

vi.mock('$app/pages/invoices/common/atoms', () => ({
  invoiceAtom: {},
}));

vi.mock('$app/components/Modal', () => ({
  Modal: ({ children }: { children?: ReactNode }) =>
    createElement('div', null, children),
}));

vi.mock('$app/components/clients/ClientSelector', () => ({
  ClientSelector: () => null,
}));

vi.mock('$app/components/projects/ProjectSelector', () => ({
  ProjectSelector: () => null,
}));

vi.mock('$app/components/forms', () => ({
  Button: ({
    onClick,
    children,
  }: {
    onClick?: () => void;
    children?: ReactNode;
  }) => createElement('button', { type: 'button', onClick }, children),
  Checkbox: () => null,
  InputField: ({
    label,
    onValueChange,
  }: {
    label?: string;
    onValueChange?: (v: string) => void;
  }) => createElement('input', { 'data-label': label, onValueChange }),
  InputLabel: () => null,
}));

import { QuickLogTimeModal } from '$app/pages/tasks/common/components/QuickLogTimeModal';
import { useAddTasksOnInvoice } from '$app/pages/tasks/common/hooks/useAddTasksOnInvoice';
import { useInvoiceTask } from '$app/pages/tasks/common/hooks/useInvoiceTask';
import { resolveTaskRate } from '$app/pages/tasks/common/hooks/useResolveTaskRate';

const makeTask = (overrides: Partial<Task> = {}): Task =>
  ({
    id: 'task-1',
    client_id: 'client-1',
    project_id: '',
    invoice_id: '',
    description: 'Billable work',
    time_log: JSON.stringify([[1700000000, 1700003600, '', true]]),
    rate: 0,
    custom_value1: '',
    custom_value2: '',
    custom_value3: '',
    custom_value4: '',
    ...overrides,
  }) as Task;

let renderer: ReactTestRenderer | undefined;

beforeEach(() => {
  vi.clearAllMocks();
  mocks.company = {
    id: 'company-1',
    enabled_tax_rates: 0,
    settings: {
      default_task_rate: 50,
    },
  } as unknown as Company;
  mocks.groupSettings = [];
  mocks.blankInvoice = { line_items: [] } as unknown as Invoice;
  mocks.fetchQuery.mockImplementation((opts) => opts.queryFn());
  mocks.clientFind.mockResolvedValue({
    id: 'client-1',
    settings: {},
  });
  mocks.request.mockResolvedValue({ data: { data: { id: 'saved-1' } } });
});

afterEach(() => {
  if (renderer) {
    act(() => {
      renderer?.unmount();
    });
    renderer = undefined;
  }
});

describe('Task rate fallback when invoicing tasks (Issue #25)', () => {
  test('useInvoiceTask falls back through project -> client -> group -> company and keeps explicit task.rate', async () => {
    mocks.groupSettings = [
      {
        id: 'group-1',
        settings: { default_task_rate: 75 },
      } as unknown as GroupSettings,
    ];

    const projectRateTask = makeTask({
      id: 't-proj',
      rate: 0,
      project_id: 'proj-1',
      project: { id: 'proj-1', task_rate: 120 } as Project,
      client: {
        id: 'client-1',
        settings: { default_task_rate: 90 },
      } as unknown as Client,
    });
    const clientRateTask = makeTask({
      id: 't-client',
      rate: 0,
      client: {
        id: 'client-1',
        group_settings_id: 'group-1',
        settings: { default_task_rate: 90 },
      } as unknown as Client,
    });
    const groupRateTask = makeTask({
      id: 't-group',
      rate: 0,
      client: {
        id: 'client-1',
        group_settings_id: 'group-1',
        settings: {},
      } as Client,
    });
    const companyRateTask = makeTask({
      id: 't-company',
      rate: 0,
      client: { id: 'client-1', settings: {} } as Client,
    });
    const explicitRateTask = makeTask({
      id: 't-explicit',
      rate: 150,
      project: { id: 'proj-1', task_rate: 120 } as Project,
    });

    await useInvoiceTask()([
      projectRateTask,
      clientRateTask,
      groupRateTask,
      companyRateTask,
      explicitRateTask,
    ]);

    const invoice = mocks.setInvoice.mock.lastCall![0] as Invoice;
    expect(
      invoice.line_items.map((item) => ({
        task_id: item.task_id,
        cost: item.cost,
        line_total: item.line_total,
      }))
    ).toEqual([
      { task_id: 't-proj', cost: 120, line_total: 120 },
      { task_id: 't-client', cost: 90, line_total: 90 },
      { task_id: 't-group', cost: 75, line_total: 75 },
      { task_id: 't-company', cost: 50, line_total: 50 },
      { task_id: 't-explicit', cost: 150, line_total: 150 },
    ]);
  });

  test('useInvoiceTask fetches missing project/client once when task relations are absent', async () => {
    mocks.request.mockResolvedValue({
      data: { data: { id: 'proj-9', task_rate: 110 } },
    });

    const t1 = makeTask({ id: 't-1', rate: 0, project_id: 'proj-9' });
    const t2 = makeTask({ id: 't-2', rate: 0, project_id: 'proj-9' });

    await useInvoiceTask()([t1, t2]);

    expect(mocks.request).toHaveBeenCalledTimes(1);
    expect(mocks.request).toHaveBeenCalledWith(
      'GET',
      '/api/v1/projects/proj-9?include=client',
      {},
      { skipIntercept: true }
    );
    const invoice = mocks.setInvoice.mock.lastCall![0] as Invoice;
    expect(invoice.line_items[0]).toMatchObject({ cost: 110, line_total: 110 });
    expect(invoice.line_items[1]).toMatchObject({ cost: 110, line_total: 110 });
  });

  test('useAddTasksOnInvoice resolves fallback rate when task.rate is 0', async () => {
    const taskWithCompanyFallback = makeTask({
      id: 't-add',
      rate: 0,
      client: { id: 'client-1', settings: {} } as Client,
    });

    const addTasks = useAddTasksOnInvoice({ tasks: [taskWithCompanyFallback] });
    await addTasks({ id: 'inv-1', line_items: [] } as unknown as Invoice);

    const updated = mocks.setInvoice.mock.lastCall![0] as Invoice;
    expect(updated.line_items[0]).toMatchObject({
      task_id: 't-add',
      cost: 50,
      line_total: 50,
    });
  });

  test('QuickLogTimeModal omits rate from POST /api/v1/tasks so server resolves default rate', () => {
    act(() => {
      renderer = create(
        createElement(QuickLogTimeModal, {
          visible: true,
          setVisible: vi.fn(),
          defaults: { clientId: 'client-1' },
        })
      );
    });

    const durationInput = renderer!.root
      .findAllByType('input')
      .find((node) => node.props['data-label'] === 'duration');
    expect(durationInput).toBeDefined();

    act(() => {
      durationInput!.props.onValueChange('1:00');
    });

    const saveButton = renderer!.root.findByType('button');
    act(() => {
      saveButton.props.onClick();
    });

    expect(mocks.request).toHaveBeenCalledTimes(1);
    const [method, url, payload] = mocks.request.mock.calls[0];
    expect(method).toBe('POST');
    expect(url).toBe('/api/v1/tasks');
    expect(payload).not.toHaveProperty('rate');
  });

  test('resolveTaskRate respects explicit $0 client and group settings while skipping unset values', () => {
    const groupSettings = [
      {
        id: 'group-paid',
        settings: { default_task_rate: 75 },
      },
      {
        id: 'group-zero',
        settings: { default_task_rate: 0 },
      },
    ] as unknown as GroupSettings[];

    // Explicit $0 on client does not fall back to group or company
    expect(
      resolveTaskRate(
        {
          rate: 0,
          client: {
            id: 'client-1',
            group_settings_id: 'group-paid',
            settings: { default_task_rate: 0 },
          } as unknown as Client,
        },
        mocks.company,
        groupSettings
      )
    ).toBe(0);

    // Explicit $0 on group (via groupSettings list) does not fall back to company
    expect(
      resolveTaskRate(
        {
          rate: 0,
          client: {
            id: 'client-1',
            group_settings_id: 'group-zero',
            settings: {},
          } as unknown as Client,
        },
        mocks.company,
        groupSettings
      )
    ).toBe(0);

    // Explicit $0 on embedded client.group_settings does not fall back to company
    expect(
      resolveTaskRate(
        {
          rate: 0,
          client: {
            id: 'client-1',
            group_settings_id: 'group-zero',
            settings: {},
            group_settings: {
              id: 'group-zero',
              settings: { default_task_rate: 0 },
            },
          } as unknown as Client,
        },
        mocks.company,
        []
      )
    ).toBe(0);

    // Unset / empty string / null / undefined client & group settings skip to next level
    for (const unsetValue of [undefined, null, '', '   ']) {
      expect(
        resolveTaskRate(
          {
            rate: 0,
            client: {
              id: 'client-1',
              group_settings_id: 'group-paid',
              settings: { default_task_rate: unsetValue },
            } as unknown as Client,
          },
          mocks.company,
          groupSettings
        )
      ).toBe(75);

      expect(
        resolveTaskRate(
          {
            rate: 0,
            client: {
              id: 'client-1',
              group_settings_id: 'group-unset',
              settings: { default_task_rate: unsetValue },
              group_settings: {
                id: 'group-unset',
                settings: { default_task_rate: unsetValue },
              },
            } as unknown as Client,
          },
          mocks.company,
          []
        )
      ).toBe(50);
    }

    // task.rate = 0 and project.task_rate = 0 still fall back to client -> group -> company
    expect(
      resolveTaskRate(
        {
          rate: 0,
          project: { id: 'proj-1', task_rate: 0 } as Project,
          client: {
            id: 'client-1',
            group_settings_id: 'group-paid',
            settings: {},
          } as unknown as Client,
        },
        mocks.company,
        groupSettings
      )
    ).toBe(75);

    // Embedded client.group_settings resolves group rate when groupSettings list is empty
    expect(
      resolveTaskRate(
        {
          rate: 0,
          client: {
            id: 'client-1',
            group_settings_id: 'group-paid',
            settings: {},
            group_settings: {
              id: 'group-paid',
              settings: { default_task_rate: 85 },
            },
          } as unknown as Client,
        },
        mocks.company,
        []
      )
    ).toBe(85);
  });

  test('useInvoiceTask keeps explicit $0 client and group rates and does not fall back to company', async () => {
    mocks.groupSettings = [
      {
        id: 'group-paid',
        settings: { default_task_rate: 75 },
      } as unknown as GroupSettings,
      {
        id: 'group-zero',
        settings: { default_task_rate: 0 },
      } as unknown as GroupSettings,
    ];

    const clientZeroTask = makeTask({
      id: 't-client-zero',
      rate: 0,
      client: {
        id: 'client-1',
        group_settings_id: 'group-paid',
        settings: { default_task_rate: 0 },
      } as unknown as Client,
    });
    const groupZeroTask = makeTask({
      id: 't-group-zero',
      rate: 0,
      client: {
        id: 'client-2',
        group_settings_id: 'group-zero',
        settings: {},
      } as unknown as Client,
    });

    await useInvoiceTask()([clientZeroTask, groupZeroTask]);

    const invoice = mocks.setInvoice.mock.lastCall![0] as Invoice;
    expect(
      invoice.line_items.map((item) => ({
        task_id: item.task_id,
        cost: item.cost,
        line_total: item.line_total,
      }))
    ).toEqual([
      { task_id: 't-client-zero', cost: 0, line_total: 0 },
      { task_id: 't-group-zero', cost: 0, line_total: 0 },
    ]);
  });

  test('useInvoiceTask fetches client with group_settings when task.client lacks group_settings', async () => {
    mocks.groupSettings = [];
    mocks.clientFind.mockImplementation(async (id: string) => {
      if (id === 'client-paid-group') {
        return {
          id,
          group_settings_id: 'group-1',
          settings: {},
          group_settings: {
            id: 'group-1',
            settings: { default_task_rate: 95 },
          },
        };
      }

      return {
        id,
        group_settings_id: 'group-zero',
        settings: {},
        group_settings: {
          id: 'group-zero',
          settings: { default_task_rate: 0 },
        },
      };
    });

    const paidGroupTask = makeTask({
      id: 't-fetch-group-paid',
      rate: 0,
      client_id: 'client-paid-group',
      client: {
        id: 'client-paid-group',
        group_settings_id: 'group-1',
        settings: {},
      } as unknown as Client,
    });
    const zeroGroupTask = makeTask({
      id: 't-fetch-group-zero',
      rate: 0,
      client_id: 'client-zero-group',
      client: {
        id: 'client-zero-group',
        group_settings_id: 'group-zero',
        settings: {},
      } as unknown as Client,
    });

    await useInvoiceTask()([paidGroupTask]);

    expect(mocks.clientFind).toHaveBeenCalledWith('client-paid-group');
    let invoice = mocks.setInvoice.mock.lastCall![0] as Invoice;
    expect(invoice.line_items[0]).toMatchObject({
      task_id: 't-fetch-group-paid',
      cost: 95,
      line_total: 95,
    });

    await useInvoiceTask()([zeroGroupTask]);

    expect(mocks.clientFind).toHaveBeenCalledWith('client-zero-group');
    invoice = mocks.setInvoice.mock.lastCall![0] as Invoice;
    expect(invoice.line_items[0]).toMatchObject({
      task_id: 't-fetch-group-zero',
      cost: 0,
      line_total: 0,
    });
  });

  test('useInvoiceTask skips client fetch when project.task_rate is already positive', async () => {
    const projectRateTask = makeTask({
      id: 't-proj-only',
      rate: 0,
      client_id: 'client-1',
      project_id: 'proj-1',
      project: { id: 'proj-1', task_rate: 120 } as Project,
    });

    await useInvoiceTask()([projectRateTask]);

    expect(mocks.clientFind).not.toHaveBeenCalled();
    expect(mocks.request).not.toHaveBeenCalled();

    const invoice = mocks.setInvoice.mock.lastCall![0] as Invoice;
    expect(invoice.line_items[0]).toMatchObject({
      task_id: 't-proj-only',
      cost: 120,
      line_total: 120,
    });
  });
});
