import {
  resetAccountBeforeAll,
  test,
  expect,
  uniqueName,
  type ApiFixture,
} from './fixtures';
import {
  getCompany,
  newApiRequestContext,
  putCompanySettings,
} from './api-helpers';
import {
  chooseTaskInvoice,
  listRow,
  openList,
  startSession,
} from './document-isolation-helpers';
import type { Page } from '@playwright/test';

resetAccountBeforeAll();

const COMPANY_RATE = 50;
const CLIENT_RATE = 90;
const GROUP_RATE = 75;
const PROJECT_RATE = 120;
const EXPLICIT_RATE = 150;
const ONE_HOUR_LOG = JSON.stringify([[1700000000, 1700003600, '', true]]);

test('invoicing a zero-rate task uses company, client, group, and project fallbacks', async ({
  page,
  api,
  settingsGuard,
}) => {
  test.setTimeout(120000);
  await settingsGuard.snapshot();
  await setCompanyTaskRate(api, COMPANY_RATE);

  const companyClient = await createClient(api, 'company-rate');
  const clientRateClient = await createClient(api, 'client-rate', {
    default_task_rate: CLIENT_RATE,
  });
  const group = await api.createEntity('group_settings', {
    name: uniqueName('task-rate-group'),
    settings: { default_task_rate: GROUP_RATE },
  });
  const groupClient = await createClient(api, 'group-rate', undefined, {
    group_settings_id: group.id,
  });
  const projectClient = await createClient(api, 'project-rate', {
    default_task_rate: CLIENT_RATE,
  });
  const project = await api.createEntity('projects', {
    name: uniqueName('task-rate-project'),
    client_id: projectClient.id,
    task_rate: PROJECT_RATE,
  });

  const companyTask = await createZeroRateTask(api, {
    clientId: companyClient.id,
    description: uniqueName('company-fallback'),
  });
  const clientTask = await createZeroRateTask(api, {
    clientId: clientRateClient.id,
    description: uniqueName('client-fallback'),
  });
  const groupTask = await createZeroRateTask(api, {
    clientId: groupClient.id,
    description: uniqueName('group-fallback'),
  });
  const projectTask = await createZeroRateTask(api, {
    clientId: projectClient.id,
    projectId: String(project.id),
    description: uniqueName('project-fallback'),
  });
  const explicitTask = await createZeroRateTask(api, {
    clientId: projectClient.id,
    projectId: String(project.id),
    description: uniqueName('explicit-rate'),
    rate: EXPLICIT_RATE,
  });

  await startSession(page, api);
  await openList(page, 'tasks');

  await expectInvoiceTaskRate(page, api, companyTask, COMPANY_RATE);
  await returnToTasks(page);
  await expectInvoiceTaskRate(page, api, clientTask, CLIENT_RATE);
  await returnToTasks(page);
  await expectInvoiceTaskRate(page, api, groupTask, GROUP_RATE);
  await returnToTasks(page);
  await expectInvoiceTaskRate(page, api, projectTask, PROJECT_RATE);
  await returnToTasks(page);
  await expectInvoiceTaskRate(page, api, explicitTask, EXPLICIT_RATE);
});

test('adding an unbilled zero-rate task to an invoice uses the fallback rate', async ({
  page,
  api,
  settingsGuard,
}) => {
  test.setTimeout(90000);
  await settingsGuard.snapshot();
  await setCompanyTaskRate(api, COMPANY_RATE);

  const client = await createClient(api, 'append-rate', {
    default_task_rate: CLIENT_RATE,
  });
  const billed = await createZeroRateTask(api, {
    clientId: client.id,
    description: uniqueName('append-seed'),
    rate: EXPLICIT_RATE,
  });
  const unbilled = await createZeroRateTask(api, {
    clientId: client.id,
    description: uniqueName('append-fallback'),
  });

  await startSession(page, api);
  await openList(page, 'tasks');
  await chooseTaskInvoice(page, [listRow(page, billed.id)], false);
  await expect(await taskLineRate(page, billed.description)).toBe(EXPLICIT_RATE);

  await page.locator('.fixed.right-10.bottom-10').click();
  const dialog = page.getByRole('dialog').filter({ hasText: 'Add Item' });
  const tasksLoaded = page.waitForResponse(
    (response) =>
      response.url().includes('/api/v1/tasks?') &&
      response.url().includes('client_status=uninvoiced') &&
      response.ok()
  );
  await dialog.getByRole('button', { name: 'Tasks', exact: true }).click();
  await tasksLoaded;
  const selector = dialog.getByRole('combobox', { name: 'Tasks', exact: true });
  await selector.click();
  await page
    .getByRole('option')
    .filter({ hasText: String(unbilled.number) })
    .click();
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(dialog).not.toBeVisible();

  expect(await taskLineRate(page, unbilled.description)).toBe(CLIENT_RATE);
});

test('quick log time stores the resolved default rate instead of 0', async ({
  page,
  api,
  settingsGuard,
}) => {
  test.setTimeout(90000);
  await settingsGuard.snapshot();
  await setCompanyTaskRate(api, COMPANY_RATE);

  const client = await createClient(api, 'quick-log-rate', {
    default_task_rate: CLIENT_RATE,
  });
  const description = uniqueName('quick-log-fallback');

  await startSession(page, api);
  await page.goto('/tasks/daily?date=2026-06-09');
  await page.waitForURL('**/tasks/daily?date=2026-06-09');

  await page
    .getByRole('main')
    .getByRole('button', { name: 'Log Time', exact: true })
    .first()
    .click();

  const dialog = page.getByRole('dialog', { name: 'Log Time' });
  await expect(dialog).toBeVisible({ timeout: 10000 });

  await selectClient(page, dialog, client.name);
  await dialog
    .getByText('Description', { exact: true })
    .locator('xpath=ancestor::div[contains(@class, "w-full")][1]')
    .getByRole('textbox')
    .fill(description);
  await dialog
    .getByText('Duration', { exact: true })
    .locator('xpath=ancestor::div[contains(@class, "w-full")][1]')
    .getByRole('textbox')
    .fill('1:00');

  const createTaskResponse = page.waitForResponse(
    (response) =>
      response.url().includes('/api/v1/tasks') &&
      response.request().method() === 'POST',
    { timeout: 10000 }
  );

  await dialog.getByRole('button', { name: 'Save', exact: true }).click();

  const createdTaskResponse = await createTaskResponse;
  expect(createdTaskResponse.ok()).toBeTruthy();

  const payload = createdTaskResponse.request().postDataJSON() as Record<
    string,
    unknown
  >;
  expect(payload).not.toHaveProperty('rate');

  const createdTask = (await createdTaskResponse.json()).data;
  api.trackEntity('tasks', createdTask.id);
  expect(Number(createdTask.rate)).toBe(CLIENT_RATE);

  await expect(dialog).not.toBeVisible({ timeout: 10000 });

  await openList(page, 'tasks');
  await expectInvoiceTaskRate(
    page,
    api,
    {
      id: String(createdTask.id),
      description,
    },
    CLIENT_RATE
  );
});

async function setCompanyTaskRate(api: ApiFixture, rate: number) {
  const { companyId } = await getCompany(api.context);
  await putCompanySettings(api.context, companyId, {
    default_task_rate: rate,
  });
}

async function createClient(
  api: ApiFixture,
  prefix: string,
  settings?: Record<string, unknown>,
  extras: Record<string, unknown> = {}
) {
  const client = await api.createEntity('clients', {
    name: uniqueName(prefix),
    contacts: [
      {
        first_name: 'Rate',
        email: uniqueName(prefix) + '@example.test',
      },
    ],
    ...extras,
  });
  expect(client?.id, 'API setup must create a client').toBeTruthy();

  if (settings || extras.group_settings_id) {
    const current = await fetchEntity(api, 'clients', String(client.id));
    await putEntity(api, 'clients', String(client.id), {
      ...current,
      ...extras,
      settings: {
        ...((current.settings as Record<string, unknown>) || {}),
        ...(settings || {}),
      },
    });
  }

  const saved = await fetchEntity(api, 'clients', String(client.id));
  if (settings?.default_task_rate !== undefined) {
    expect(
      Number((saved.settings as { default_task_rate?: number }).default_task_rate)
    ).toBe(Number(settings.default_task_rate));
  }
  if (extras.group_settings_id) {
    expect(String(saved.group_settings_id)).toBe(String(extras.group_settings_id));
  }

  return { id: String(client.id), name: String(client.name) };
}

async function createZeroRateTask(
  api: ApiFixture,
  opts: {
    clientId: string;
    description: string;
    projectId?: string;
    rate?: number;
  }
) {
  const task = await api.createEntity('tasks', {
    client_id: opts.clientId,
    ...(opts.projectId ? { project_id: opts.projectId } : {}),
    description: opts.description,
    rate: opts.rate ?? 0,
    time_log: ONE_HOUR_LOG,
  });
  expect(task?.id).toBeTruthy();
  expect(Number(task.rate)).toBe(opts.rate ?? 0);
  return {
    id: String(task.id),
    number: String(task.number),
    description: opts.description,
  };
}

async function expectInvoiceTaskRate(
  page: Page,
  api: ApiFixture,
  task: { id: string; description: string },
  expectedRate: number
) {
  await chooseTaskInvoice(page, [listRow(page, task.id)], false);
  expect(await taskLineRate(page, task.description)).toBe(expectedRate);

  await page
    .locator('[data-cy="topNavbar"]')
    .getByRole('button', { name: 'Save', exact: true })
    .click();
  await page.waitForURL('**/invoices/**/edit**');

  const invoiceId = page.url().match(/\/invoices\/([^/]+)\/edit/)?.[1];
  expect(invoiceId).toBeTruthy();
  api.trackEntity('invoices', String(invoiceId));

  const invoice = await fetchEntity(api, 'invoices', String(invoiceId));
  const line = (
    invoice.line_items as { task_id?: string; cost?: number }[]
  ).find((item) => item.task_id === task.id);
  expect(line?.cost).toBe(expectedRate);
}

async function taskLineRate(page: Page, description: string) {
  await page
    .locator('[data-cy="tabs"]')
    .getByRole('button', { name: /Tasks/ })
    .click();

  const rows = page.locator('tr[id^="line-item-"]');
  await expect(rows.first()).toBeVisible();

  const count = await rows.count();
  for (let index = 0; index < count; index += 1) {
    const row = rows.nth(index);
    const notes = row.locator('textarea#notes');
    if ((await notes.count()) === 0) {
      continue;
    }
    if ((await notes.inputValue()).includes(description)) {
      const raw = await row.locator('input#cost').inputValue();
      return Number(raw.replace(/,/g, ''));
    }
  }

  throw new Error(`No invoice task line found for ${description}`);
}

async function returnToTasks(page: Page) {
  await page.locator('[data-cy="navigationBar"] a[href="/tasks"]').click();
  const discard = page.getByRole('button', {
    name: 'Discard Changes',
    exact: true,
  });
  await expect
    .poll(
      async () =>
        new URL(page.url()).pathname === '/tasks' || (await discard.isVisible())
    )
    .toBe(true);
  if (await discard.isVisible()) {
    await discard.click();
  }
  await expect(page.locator('[data-cy="dataTable"]')).toBeVisible();
}

async function fetchEntity(api: ApiFixture, type: string, id: string) {
  const context = await newApiRequestContext({
    baseURL: api.context.baseUrl,
  });

  try {
    const response = await context.get(`/api/v1/${type}/${id}`, {
      headers: api.context.headers,
    });
    expect(response.ok()).toBeTruthy();
    return (await response.json()).data as Record<string, unknown>;
  } finally {
    await context.dispose();
  }
}

async function putEntity(
  api: ApiFixture,
  type: string,
  id: string,
  data: Record<string, unknown>
) {
  const context = await newApiRequestContext({
    baseURL: api.context.baseUrl,
  });

  try {
    const response = await context.put(`/api/v1/${type}/${id}`, {
      headers: api.context.headers,
      data,
    });
    expect(response.ok()).toBeTruthy();
    return (await response.json()).data as Record<string, unknown>;
  } finally {
    await context.dispose();
  }
}

async function selectClient(
  page: Page,
  dialog: ReturnType<Page['getByRole']>,
  name: string
) {
  const input = dialog.getByTestId('combobox-input-field').first();
  await expect(input).toBeVisible({ timeout: 10000 });
  await input.click();
  await input.fill(name);
  const option = page.getByRole('option', { name }).first();
  await expect(option).toBeVisible({ timeout: 10000 });
  await option.click();
}
