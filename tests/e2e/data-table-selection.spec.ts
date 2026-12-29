import type { Page } from '@playwright/test';
import { type ApiFixture, expect, test, uniqueName } from './fixtures';
import { resetUserReactSettings } from './api-helpers';
import { login } from './helpers';

async function openProducts(
  page: Page,
  api: ApiFixture,
  suffixes = ['first', 'second']
) {
  const prefix = uniqueName('table');
  const keys = suffixes.map((suffix) => prefix + '-' + suffix);
  const ids: string[] = [];
  for (const key of keys) {
    const product = await api.createEntity('products', {
      product_key: key,
      price: 10,
    });
    expect(product?.id).toBeTruthy();
    ids.push(String(product.id));
  }
  await login(page);
  await page
    .locator('[data-cy="navigationBar"]')
    .getByRole('link', { name: 'Products', exact: true })
    .click();
  const table = page.locator('[data-cy="dataTable"]');
  const filter = table.locator('#filter');
  const rows = table.locator('tbody tr');
  const header = table.locator('thead input[type="checkbox"]');
  const bulk = table.locator('[data-cy="bulkActionsTrigger"]');
  const checks = rows.locator('[data-cy="dataTableCheckbox"]');
  const filtered = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return (
      url.pathname === '/api/v1/products' &&
      url.searchParams.get('filter') === prefix &&
      response.ok()
    );
  });
  await filter.fill(prefix);
  await filtered;
  await expect(checks).toHaveCount(Math.min(keys.length, 10));
  for (const key of keys.slice(-10)) {
    await expect(rows.getByText(key, { exact: true })).toHaveCount(1);
  }
  return { table, prefix, keys, ids, filter, rows, header, bulk, checks };
}

async function switchProducts(page: Page, api: ApiFixture) {
  const products = await openProducts(page, api);
  const { keys, filter, rows, header, checks, bulk } = products;
  await filter.fill(keys[0]);
  await expect(checks).toHaveCount(1);
  await expect(rows).toContainText(keys[0]);
  await checks.click();
  await expect(header).toBeChecked();
  await expect(bulk).toBeEnabled();
  await filter.fill(keys[1]);
  await expect(rows).toContainText(keys[1]);
  await expect(checks).not.toBeChecked();
  return products;
}

test('switching to a different product clears Select All and bulk actions', async ({
  page,
  api,
}) => {
  const { header, bulk } = await switchProducts(page, api);
  await expect.soft(header).not.toBeChecked();
  await expect(bulk).toBeHidden();
});

test('clearing the search does not restore a previous selection', async ({
  page,
  api,
}) => {
  const { filter, rows, keys, bulk } = await switchProducts(page, api);
  await filter.clear();
  const first = rows.filter({ hasText: keys[0] }).getByRole('checkbox');
  await expect(first).toBeVisible();
  await expect(first).not.toBeChecked();
  await expect(bulk).toBeHidden();
});

test('selecting three products does not select an equally sized result set', async ({
  page,
  api,
}) => {
  const { prefix, filter, header, checks, rows, bulk } = await openProducts(
    page,
    api,
    ['a1', 'a2', 'a3', 'b1', 'b2', 'b3']
  );
  await filter.fill(prefix + '-a');
  await expect(checks).toHaveCount(3);
  await header.click();
  await expect(rows.locator('input:checked')).toHaveCount(3);
  await filter.fill(prefix + '-b');
  await expect(rows.filter({ hasText: prefix + '-b' })).toHaveCount(3);
  await expect(rows.locator('input:checked')).toHaveCount(0);
  await expect(header).not.toBeChecked();
  await expect(bulk).toBeHidden();
});

test('an empty search result cannot offer bulk actions for hidden products', async ({
  page,
  api,
}) => {
  const { prefix, filter, header, bulk, table } = await openProducts(page, api);
  await header.click();
  await expect(bulk).toBeEnabled();
  await filter.fill(prefix + '-missing');
  await expect(
    table.getByText('No records found', { exact: true })
  ).toBeVisible();
  await expect(bulk).toBeHidden();
});

test('bulk archive after switching filters sends only the newly checked product', async ({
  page,
  api,
}) => {
  const { checks, ids, bulk } = await switchProducts(page, api);
  await checks.click();
  await expect(checks).toBeChecked();
  await bulk.click();
  // Capture the real UI request without archiving a hidden record.
  await page.route('**/api/v1/products/bulk', (route) =>
    route.fulfill({ json: { data: [] } })
  );
  const [request] = await Promise.all([
    page.waitForRequest(
      (req) =>
        req.method() === 'POST' &&
        new URL(req.url()).pathname === '/api/v1/products/bulk'
    ),
    page
      .locator('[data-cy="bulkActionsDropdown"]')
      .getByRole('button', { name: 'Archive', exact: true })
      .click(),
  ]);
  expect(
    request.postDataJSON(),
    'The original product ' + ids[0] + ' is hidden'
  ).toMatchObject({
    action: 'archive',
    ids: [ids[1]],
  });
});

test('row highlighting, select all and deselection stay in sync', async ({
  page,
  api,
}) => {
  const { rows, checks, header, bulk } = await openProducts(page, api);
  const before = await rows
    .first()
    .evaluate((row) => getComputedStyle(row).backgroundColor);
  await checks.first().click();
  await expect(checks.first()).toBeChecked();
  await expect(rows.first()).not.toHaveCSS('background-color', before);
  await expect(rows.last()).toHaveCSS('background-color', before);
  await expect(header).not.toBeChecked();
  await expect(bulk).toBeEnabled();
  await header.click();
  await expect(checks.last()).toBeChecked();
  await expect(header).toBeChecked();
  await header.click();
  await expect(checks.first()).not.toBeChecked();
  await expect(checks.last()).not.toBeChecked();
  await expect(rows.first()).toHaveCSS('background-color', before);
  await expect(bulk).toBeHidden();
});

test('bulk archive sends only checked product IDs and resets selection on refresh', async ({
  page,
  api,
}) => {
  const { table, keys, ids, rows, header, bulk, checks } = await openProducts(
    page,
    api
  );
  await rows.filter({ hasText: keys[0] }).getByRole('checkbox').click();
  await bulk.click();
  const archive = page
    .locator('[data-cy="bulkActionsDropdown"]')
    .getByRole('button', { name: 'Archive', exact: true });
  const request = page.waitForRequest(
    (req) =>
      req.method() === 'POST' &&
      new URL(req.url()).pathname === '/api/v1/products/bulk'
  );
  let resume!: () => void;
  const gate = new Promise<void>((resolve) => {
    resume = resolve;
  });
  await page.route('**/api/v1/products?**', async (route) => {
    await gate;
    await route.continue();
  });
  try {
    await archive.click();
    expect((await request).postDataJSON()).toMatchObject({
      action: 'archive',
      ids: [ids[0]],
    });
    await expect(table.locator('tbody')).toHaveCSS('pointer-events', 'none');
    await expect(checks).toHaveCount(2);
    await expect(bulk).toBeHidden();
  } finally {
    resume();
  }
  await expect(checks).toHaveCount(1);
  await expect(rows).toContainText(keys[1]);
  await expect(checks).not.toBeChecked();
  await expect(header).not.toBeChecked();
});

test('row actions follow the correct product when switching menus', async ({
  page,
  api,
}) => {
  const { rows, keys, ids, checks } = await openProducts(page, api);
  for (const index of [0, 1, 0]) {
    const row = rows.filter({ hasText: keys[index] });
    const trigger = row.getByRole('button', { name: 'Actions' });
    await trigger.click();
    const edit = page.getByRole('link', { name: 'Edit', exact: true });
    await expect(edit).toHaveAttribute(
      'href',
      new RegExp('/products/' + ids[index] + '/edit$')
    );
    await trigger.click();
    await expect(edit).toBeHidden();
  }
  await expect(checks.first()).not.toBeChecked();
  await expect(checks.last()).not.toBeChecked();
});

test('sorting clears selected products in both directions', async ({
  page,
  api,
}) => {
  const { table, rows, keys, header, bulk } = await openProducts(page, api);
  const selected = rows.filter({ hasText: keys[0] }).getByRole('checkbox');
  const column = table.locator('thead').getByText('Product', { exact: true });
  for (const direction of ['asc', 'desc']) {
    await selected.click();
    await expect(bulk).toBeEnabled();
    const sorted = page.waitForResponse((response) => {
      const url = new URL(response.url());
      return (
        url.pathname === '/api/v1/products' &&
        url.searchParams.get('sort') === 'product_key|' + direction &&
        response.ok()
      );
    });
    await column.click();
    await sorted;
    await expect(rows.first()).toContainText(keys[direction === 'asc' ? 0 : 1]);
    await expect(selected).not.toBeChecked();
    await expect(bulk).toBeHidden();
    await expect(
      rows.filter({ hasText: keys[1] }).getByRole('checkbox')
    ).not.toBeChecked();
    await expect(header).not.toBeChecked();
  }
});

test('narrowing the search clears selection even if the checked product remains visible', async ({
  page,
  api,
}) => {
  const { filter, rows, keys, bulk, checks } = await openProducts(page, api);
  const selected = rows.filter({ hasText: keys[0] }).getByRole('checkbox');
  await selected.click();
  await expect(selected).toBeChecked();
  await filter.fill(keys[0]);
  await expect(checks).toHaveCount(1);
  await expect(selected).toBeVisible();
  await expect(selected).not.toBeChecked();
  await expect(bulk).toBeHidden();
});

test('changing lifecycle to Archived clears active product selections', async ({
  page,
  api,
}) => {
  const { table, checks, bulk } = await openProducts(page, api);
  await checks.first().click();
  await expect(bulk).toBeEnabled();
  await table.getByText('Lifecycle:', { exact: true }).locator('..').click();
  const menu = page.locator('[class*="-menu"]').filter({
    has: page.getByRole('button', { name: 'Apply', exact: true }),
  });
  await menu.getByText('Active', { exact: true }).click();
  await menu.getByText('Archived', { exact: true }).click();
  await menu.getByRole('button', { name: 'Apply', exact: true }).click();
  await expect(
    table.getByText('No records found', { exact: true })
  ).toBeVisible();
  await expect(bulk).toBeHidden();
});

test('changing pages clears selection, including returning to a cached page', async ({
  page,
  api,
}) => {
  await resetUserReactSettings(api.context);
  const { table, rows, checks, header, bulk } = await openProducts(
    page,
    api,
    Array.from({ length: 11 }, (_, i) => String(i))
  );
  for (const [button, count] of [
    ['paginationNextPage', 1],
    ['paginationPreviousPage', 10],
  ] as const) {
    await checks.first().click();
    await expect(bulk).toBeEnabled();
    await table.locator(`[data-cy="${button}"]`).click();
    await expect(checks).toHaveCount(count);
    await expect(rows.locator('input:checked')).toHaveCount(0);
    await expect(header).not.toBeChecked();
    await expect(bulk).toBeHidden();
  }
});

test('changing rows per page clears selection even when all rows still fit', async ({
  page,
  api,
}) => {
  await resetUserReactSettings(api.context);
  const { table, checks, header, bulk } = await openProducts(page, api);
  await header.click();
  await expect(bulk).toBeEnabled();
  const size = table.getByText(/^rows:$/i).locator('..');
  await size.getByText('10', { exact: true }).click();
  await page.getByRole('option', { name: '50', exact: true }).click();
  await expect(size.getByText('50', { exact: true })).toBeVisible();
  await expect(checks).toHaveCount(2);
  await expect(checks.first()).not.toBeChecked();
  await expect(header).not.toBeChecked();
  await expect(bulk).toBeHidden();
  await resetUserReactSettings(api.context);
});

test('bulk actions disappear while a filtered page is loading', async ({
  page,
  api,
}) => {
  const { filter, keys, checks, bulk } = await openProducts(page, api);
  await checks.first().click();
  await expect(bulk).toBeEnabled();
  const pending = page.waitForRequest((request) => {
    const url = new URL(request.url());
    return (
      url.pathname === '/api/v1/products' &&
      url.searchParams.get('filter') === keys[0]
    );
  });
  let resume!: () => void;
  const gate = new Promise<void>((resolve) => {
    resume = resolve;
  });
  await page.route('**/api/v1/products?**', async (route) => {
    await gate;
    await route.continue();
  });
  try {
    await filter.fill(keys[0]);
    await pending;
    await expect(bulk).toBeHidden();
  } finally {
    resume();
  }
  await expect(checks).toHaveCount(1);
  await expect(checks).not.toBeChecked();
});
