import type { Locator, Page } from '@playwright/test';
import { getCompany, updateCompany } from './api-helpers';
import {
  chooseTaskInvoice,
  createClient,
  documentKinds,
  openList,
  seedDocument,
  startSession,
} from './document-isolation-helpers';
import {
  type ApiFixture,
  expect,
  resetAccountBeforeAll,
  test,
  uniqueName,
} from './fixtures';

resetAccountBeforeAll();

test.beforeEach(async ({ settingsGuard }) => {
  await settingsGuard.snapshot();
});

const trigger = '[data-cy="lineItemTagsTrigger"]';
const chip = '[data-cy="lineItemTagChip"]';
const search = '[data-cy="lineItemTagsSearch"]';

const designFields = {
  product_columns: '$product.tags',
  product_quote_columns: '$product.tags',
  task_columns: '$task.tags',
  invoice_details: '$invoice.tags',
  client_details: '$client.tags',
  company_details: '$company.tags',
  quote_details: '$quote.tags',
  credit_details: '$credit.tags',
  vendor_details: '$vendor.tags',
  purchase_order_details: '$purchase_order.tags',
};

async function configureTags(
  api: ApiFixture,
  enabled?: 'product_columns' | 'product_quote_columns' | 'task_columns'
) {
  const { companyId, company } = await getCompany(api.context);
  const pdf = { ...company.settings.pdf_variables };

  // Keep the columns independent so a selector reading the wrong setting fails.
  for (const [section, variable] of Object.entries(designFields)) {
    pdf[section] = (pdf[section] ?? []).filter(
      (value: string) => value !== variable
    );
    if (section === enabled) pdf[section].push(variable);
  }

  await updateCompany(api.context, companyId, {
    ...company,
    fill_products: true,
    settings: {
      ...company.settings,
      sync_invoice_quote_columns: false,
      pdf_variables: pdf,
    },
  });
}

async function createTag(
  api: ApiFixture,
  type: 'product' | 'task' | 'global' = 'product',
  name = uniqueName('tag')
) {
  const tag = await api.createEntity('tags', {
    name,
    entity_type: type,
    color: type === 'task' ? '#118833' : '#2244ff',
  });
  expect(tag?.id).toBeTruthy();
  return { ...tag, name };
}

async function createInlineTag(
  page: Page,
  api: ApiFixture,
  type: 'product' | 'task'
) {
  const name = uniqueName('new');
  const input = page.locator(search);
  await input.fill(name);
  const created = page.waitForResponse(
    (res) =>
      res.request().method() === 'POST' &&
      new URL(res.url()).pathname === '/api/v1/tags'
  );
  await input.press('Enter');
  const response = await created;
  expect(response.ok()).toBeTruthy();
  const tag = (await response.json()).data;
  api.trackEntity('tags', tag.id);
  expect(tag.name).toBe(name);
  expect(response.request().postDataJSON().entity_type).toBe(type);
  return name;
}

async function expectTagChoices(
  page: Page,
  included: string[],
  excluded: string
) {
  const panel = page.locator('[data-cy="lineItemTagsPanel"]');
  for (const name of included) {
    await expect(
      panel.getByRole('option', { name, exact: true })
    ).toBeVisible();
  }
  await expect(
    panel.getByRole('option', { name: excluded, exact: true })
  ).toHaveCount(0);
}

async function taggedProduct(api: ApiFixture) {
  const key = uniqueName('sku');
  const tag = await createTag(api);
  const product = await api.createEntity('products', {
    product_key: key,
    notes: 'Tagged ' + key,
    price: 25,
    cost: 12,
    quantity: 1,
    tags: [tag],
  });
  expect(product?.tags).toMatchObject([{ name: tag.name }]);
  return { key, tag: tag.name };
}

async function pickProduct(
  row: Locator,
  product: Awaited<ReturnType<typeof taggedProduct>>
) {
  const input = row.locator('input[data-cy="comboboxInput"]');
  await input.fill(product.key);
  const option = row
    .locator('[data-combobox-element-id]')
    .filter({ hasText: product.key });
  await expect(option).toContainText(product.tag);
  await option.click();
}

async function saveDocument(page: Page, path: string) {
  const response = page.waitForResponse(
    (res) =>
      res.request().method() === 'PUT' &&
      new URL(res.url()).pathname === '/api/v1' + path
  );
  await page.getByRole('button', { name: 'Save', exact: true }).first().click();
  const saved = await response;
  expect(saved.status()).toBe(200);
  return (await saved.json()).data.line_items;
}

for (const kind of documentKinds) {
  test(`${kind.label} copies product tags and saves tag edits on the selected row only`, async ({
    page,
    api,
  }) => {
    test.setTimeout(60000);
    await configureTags(
      api,
      kind.type === 'quotes' ? 'product_quote_columns' : 'product_columns'
    );
    const product = await taggedProduct(api);
    const extra = await createTag(api);
    const { id, notes } = await seedDocument(api, kind);
    const path = `/${kind.type}/${id}`;
    await startSession(page, api);
    await page.goto(path + '/edit');

    const row = page.locator('#line-item-0');
    const button = row.locator(trigger);
    await pickProduct(row, product);
    await expect(row.locator(chip)).toHaveText(product.tag);
    await button.click();
    await page.locator(search).fill(extra.name);
    await page.getByRole('option', { name: extra.name, exact: true }).click();
    await page.keyboard.press('Escape');
    await expect(button).toBeFocused();
    await expect(button).toHaveText('+1');
    await expect(page.locator('#line-item-1').locator(chip)).toHaveCount(0);

    const items = await saveDocument(page, path);
    expect(items).toMatchObject([
      { product_key: product.key, tags: product.tag + ',' + extra.name },
      { notes: notes[1], tags: '' },
    ]);

    await page.goto(path + '/edit');
    await expect(row.locator('input[data-cy="comboboxInput"]')).toHaveValue(
      product.key,
      { timeout: 15000 }
    );
    await expect(button).toHaveText('+1');
    await row.getByRole('button', { name: 'Remove ' + product.tag }).click();
    await expect(row.locator(chip)).toHaveText(extra.name);
    expect((await saveDocument(page, path))[0].tags).toBe(extra.name);
  });
}

test('disabling the Tags column hides editing while retaining product tags on save', async ({
  page,
  api,
}) => {
  await configureTags(api);
  const product = await taggedProduct(api);
  const { id } = await seedDocument(api, documentKinds[0]);
  const path = '/invoices/' + id;
  await startSession(page, api);
  await page.goto(path + '/edit');
  const row = page.locator('#line-item-0');
  await pickProduct(row, product);
  await expect(row.locator('#cost')).toHaveValue('25');
  await expect(row.locator(trigger)).toHaveCount(0);
  await expect(row.locator(chip)).toHaveCount(0);
  expect((await saveDocument(page, path))[0].tags).toBe(product.tag);
});

test('selecting a service preserves tagged and untagged tasks, hours and rates', async ({
  page,
  api,
}) => {
  test.setTimeout(60000);
  await configureTags(api, 'task_columns');
  const product = await taggedProduct(api);
  const original = uniqueName('legacy');
  const invoice = await api.createEntity('invoices', {
    client_id: await createClient(api),
    line_items: [
      {
        type_id: '2',
        notes: 'Site visit',
        quantity: 3,
        cost: 80,
        tags: original,
      },
      { type_id: '2', notes: 'Follow-up', quantity: 2, cost: 90, tags: '' },
    ],
  });
  expect(invoice?.id).toBeTruthy();
  const path = '/invoices/' + invoice.id;
  await startSession(page, api);
  await page.goto(path + '/edit?table=tasks');
  const row = page.locator('#line-item-0');
  await expect(row.locator(chip)).toHaveText(original);
  await pickProduct(row, product);
  await expect(row.locator(chip)).toHaveText(original);
  const untagged = page.locator('#line-item-1');
  await pickProduct(untagged, product);
  await expect(untagged.locator(chip)).toHaveCount(0);
  expect(await saveDocument(page, path)).toMatchObject([
    { product_key: product.key, tags: original, quantity: 3, cost: 80 },
    { product_key: product.key, tags: '', quantity: 2, cost: 90 },
  ]);
  await page.goto(path + '/edit?table=tasks');
  await expect(row.locator(chip)).toHaveText(original, { timeout: 15000 });
  await expect(untagged.locator(trigger)).toBeVisible();
  await expect(untagged.locator(chip)).toHaveCount(0);
});

for (const editor of ['advanced', 'guided']) {
  test(`${editor} task lines inherit task colours and offer only task and global tags`, async ({
    page,
    api,
  }) => {
    test.setTimeout(60000);
    await configureTags(api, 'task_columns');
    const clientId = await createClient(api);
    const product = await taggedProduct(api);
    const original = await createTag(api, 'task');
    await createTag(api, 'global', original.name);
    const extra = await createTag(api, 'task');
    const shared = await createTag(api, 'global');
    const description = uniqueName('visit');
    const task = await api.createEntity('tasks', {
      client_id: clientId,
      description,
      tags: [original],
      rate: 80,
      time_log: JSON.stringify([[1700000000, 1700010800, '', true]]),
    });
    expect(task?.tags).toMatchObject([{ name: original.name }]);
    const guided = editor === 'guided';
    await startSession(page, api, guided);
    if (guided) {
      await page.goto('/invoices/guided?client=' + clientId);
      await page.getByRole('button', { name: /unbilled work/i }).click();
      await page
        .getByRole('dialog')
        .getByRole('button')
        .filter({ hasText: description })
        .click();
      await expect(page.getByRole('dialog')).toHaveCount(0);
      const input = page.locator('input[id^="iw-desc-"]');
      await expect(input).toHaveValue(new RegExp(description));
      await input.click();
      await input.fill(product.key);
      await page.getByRole('option').filter({ hasText: product.key }).click();
      await expect(page.locator('input[id^="iw-qty-"]')).toHaveValue(
        /^3(\.0+)?$/
      );
      await expect(page.locator('input[id^="iw-price-"]')).toHaveValue(
        /^80(\.0+)?$/
      );
    } else {
      await openList(page, 'tasks');
      const row = page
        .locator('tr')
        .filter({ has: page.locator(`a[href*="/tasks/${task.id}/edit"]`) });
      await chooseTaskInvoice(page, [row], false);
    }

    await expect(page.locator(chip)).toHaveText(original.name);
    await expect(page.locator(chip)).toHaveCSS(
      'border-top-color',
      'rgb(17, 136, 51)'
    );
    const button = page.locator(trigger).first();
    await button.click();
    await expectTagChoices(
      page,
      [original.name, extra.name, shared.name],
      product.tag
    );
    const created = await createInlineTag(page, api, 'task');
    await expect(button).toHaveAccessibleName('Tags (2)');
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Remove ' + original.name }).click();
    await expect(page.locator(chip)).toHaveText(created);
    await button.click();
    await page
      .getByRole('option', { name: original.name, exact: true })
      .click();
    await expect(button).toHaveAccessibleName('Tags (2)');
  });
}

test('guided invoice supports tagged products, validation, inline creation and clearing', async ({
  page,
  api,
}) => {
  await configureTags(api, 'product_columns');
  const product = await taggedProduct(api);
  const task = await createTag(api, 'task');
  const shared = await createTag(api, 'global');
  const clientId = await createClient(api);
  await startSession(page, api, true);
  await page.goto('/invoices/guided?client=' + clientId);

  await page.locator('input[id^="iw-desc-"]').fill(product.key);
  const option = page.getByRole('option').filter({ hasText: product.key });
  await expect(option).toContainText(product.tag);
  await option.click();
  await expect(page.locator(chip)).toHaveText(product.tag);

  await page.locator(trigger).click();
  await expectTagChoices(page, [product.tag, shared.name], task.name);
  const input = page.locator(search);
  await input.fill('invalid,tag');
  await page.locator('[data-cy="lineItemCreateTagOption"]').click();
  await expect(page.getByText('Commas are not allowed')).toBeVisible();

  const name = await createInlineTag(page, api, 'product');
  await expect(page.locator(chip)).toHaveText([product.tag, name]);
  await page.locator('[data-cy="lineItemTagsClear"]').click();
  await expect(page.locator(chip)).toHaveCount(0);
});

test('guided product catalogue adds a new row when the first row contains only a tag', async ({
  page,
  api,
}) => {
  await configureTags(api, 'product_columns');
  const product = await taggedProduct(api);
  const manual = await createTag(api);
  const clientId = await createClient(api);
  await startSession(page, api, true);
  await page.goto('/invoices/guided?client=' + clientId);

  await page.locator(trigger).click();
  await page.locator(search).fill(manual.name);
  await page.getByRole('option', { name: manual.name, exact: true }).click();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /Product Catalog/ }).click();
  await page.locator('#iw-item-search').fill(product.key);
  const option = page
    .getByRole('dialog')
    .getByRole('button')
    .filter({ hasText: product.key });
  await expect(option).toContainText(product.tag);
  await option.click();

  await expect(page.locator(chip)).toHaveText([manual.name, product.tag]);
  const descriptions = page.locator('input[id^="iw-desc-"]');
  await expect(descriptions).toHaveCount(2);
  await expect(descriptions.first()).toHaveValue('');
  await expect(descriptions.last()).toHaveValue('Tagged ' + product.key);
});

test('Invoice Design saves the Tags variable for each detail and column section', async ({
  page,
  api,
}) => {
  await configureTags(api);
  await startSession(page, api);
  // Exercise the settings UI and real company update independently of PDF generation.
  await page.route('**/api/v1/live_design', (route) =>
    route.fulfill({
      contentType: 'application/pdf',
      body: Buffer.from('%PDF-1.4'),
    })
  );
  await page.goto('/settings/invoice_design/product_columns');
  for (const section of Object.keys(designFields)) {
    const tab =
      section === 'product_quote_columns' ? 'quote_product_columns' : section;
    const href = '/settings/invoice_design/' + tab;
    if (section !== 'product_columns') {
      await page.locator(`a[href="${href}"]`).first().click();
      await expect(page).toHaveURL(href);
    }
    await page
      .locator('dt')
      .filter({ hasText: /^Fields$/ })
      .locator('+ dd')
      .getByRole('combobox')
      .click();
    await page.getByRole('option', { name: 'Tags', exact: true }).click();
  }

  await page.getByRole('button', { name: 'Save', exact: true }).first().click();
  await expect
    .poll(async () => {
      const { company } = await getCompany(api.context);
      return company.settings.pdf_variables;
    })
    .toMatchObject(
      Object.fromEntries(
        Object.entries(designFields).map(([section, variable]) => [
          section,
          expect.arrayContaining([variable]),
        ])
      )
    );
});
