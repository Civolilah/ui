import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { login } from './helpers';

const invalidateProducts = (page: Page) =>
  page.evaluate(() =>
    window.dispatchEvent(
      new CustomEvent('refetch', { detail: { property: ['products'] } })
    )
  );

const products = [
  {
    id: 'fa',
    product_key: 'A-LAMP',
    notes: 'old note',
    price: 10,
    cost: 8,
    quantity: 1,
    tax_id: '1',
  },
  {
    id: 'fb',
    product_key: 'B-LAMP',
    notes: 'new note',
    price: 75,
    cost: 55,
    quantity: 1,
    tax_id: '1',
  },
];

for (const existing of [false, true]) {
  test(`rapid keyboard selection never mixes a product key with ${existing ? 'the previous' : 'an empty'} price`, async ({
    page,
  }) => {
    // Use the seeded test company with product autofill enabled. No records are saved.
    let release!: () => void;
    const waitForConfirmation = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route('**/api/v1/products?**', async (route) => {
      const filter =
        new URL(route.request().url()).searchParams.get('filter') || '';
      if (filter === 'B-LAMP') await waitForConfirmation;
      const data = products.filter((p) =>
        p.product_key.includes(filter.trim())
      );
      await route.fulfill({ json: { data } });
    });
    await login(page);
    await page.goto('/invoices/create');
    await page
      .getByRole('button', { name: 'Add Item', exact: true })
      .first()
      .click();
    const line = page.locator('#line-item-0');
    const input = line.locator('input[data-cy="comboboxInput"]');
    const options = line.locator('[data-combobox-element-id]');
    const cost = line.locator('#cost');
    const notes = line.locator('#notes');
    await input.click();
    await expect(options).toHaveCount(2);
    if (existing) {
      await options.first().click();
      await expect(input).toHaveValue('A-LAMP');
      await expect(cost).toHaveValue('10');
      await expect(notes).toHaveValue('old note');
    }

    const previousCost = await cost.inputValue();
    const previousNotes = await notes.inputValue();
    const lookup = page.waitForRequest((request) => {
      const url = new URL(request.url());
      return (
        url.pathname === '/api/v1/products' &&
        url.searchParams.get('filter') === 'B-LAMP'
      );
    });
    await input.fill('B-LAMP');
    await input.press('ArrowDown');
    await input.press('Enter');

    await expect(input).toHaveAttribute('aria-busy', 'true');
    await expect(options).toHaveCount(0);
    await lookup;
    await input.press('Enter');
    await expect(input).toHaveAttribute('aria-busy', 'true');
    release();
    await expect(options.filter({ hasText: 'B-LAMP' })).toBeVisible();
    await expect(cost).toHaveValue(previousCost);
    await expect(notes).toHaveValue(previousNotes);
    await input.press('Enter');

    await expect(input).toHaveValue('B-LAMP');
    await expect(cost).toHaveValue('75');
    await expect(notes).toHaveValue('new note');

    // Dismissing another pending selection must leave the confirmed line intact.
    await input.fill('A-LA');
    await input.press('ArrowDown');
    await cost.click();
    await expect(input).toHaveValue('B-LAMP');
    await expect(cost).toHaveValue('75');
    await expect(notes).toHaveValue('new note');
  });
}

test('leaving a failed lookup after arrow navigation restores the committed invoice line', async ({
  page,
}) => {
  await page.route('**/api/v1/products?**', async (route) => {
    const filter = new URL(route.request().url()).searchParams.get('filter');
    if (filter === 'B-LAMP') {
      return route.fulfill({
        status: 503,
        json: { message: 'Synthetic error' },
      });
    }
    return route.fulfill({ json: { data: products } });
  });
  await login(page);
  await page.goto('/invoices/create');
  await page
    .getByRole('button', { name: 'Add Item', exact: true })
    .first()
    .click();
  const line = page.locator('#line-item-0');
  const input = line.locator('input[data-cy="comboboxInput"]');
  const alert = line.getByRole('alert');
  const cost = line.locator('#cost');
  const notes = line.locator('#notes');
  await input.click();
  await line.locator('[data-combobox-element-id]').first().click();
  await expect(cost).toHaveValue('10');
  await input.fill('B-LAMP');
  await input.press('Escape');
  await cost.click();
  await expect(input).toHaveValue('A-LAMP');

  await input.fill('B-LAMP');
  await expect(alert).toBeVisible();
  await input.press('ArrowDown');
  await input.press('Enter');
  await expect(alert).toBeVisible();
  await expect(alert.locator('button')).toHaveCount(0);
  await input.press('Tab');
  await expect(alert).toBeHidden({ timeout: 1500 });
  await expect(input).toHaveValue('A-LAMP');
  await expect(cost).toHaveValue('10');
  await expect(notes).toHaveValue('old note');
});

test('two invalidations while the product selector closes', async ({
  page,
}) => {
  let requests = 0;
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/api/v1/products?**', async (route) => {
    const filter =
      new URL(route.request().url()).searchParams.get('filter') ?? '';
    if (filter !== 'B-LAMP') return route.fulfill({ json: { data: products } });
    const order = ++requests;
    if (order === 2) await gate;
    await route.fulfill({
      json: { data: [{ ...products[1], price: order >= 3 ? 99 : 12 }] },
    });
  });
  await login(page);
  await page.goto('/invoices/create');
  await page
    .getByRole('button', { name: 'Add Item', exact: true })
    .first()
    .click();
  const line = page.locator('#line-item-0');
  const input = line.locator('input[data-cy="comboboxInput"]');
  const options = line.locator('[data-combobox-element-id]');
  const invalidate = () => invalidateProducts(page);
  await input.click();
  await expect(options).toHaveCount(2);
  await input.fill('B-LAMP');
  await expect(options).toHaveCount(1);
  await invalidate();
  await expect.poll(() => requests).toBe(2);
  await expect(options).toHaveCount(0);
  await input.press('Escape');
  await invalidate();
  release();
  await expect(input).toHaveValue('');
  await input.click();
  await input.fill('B-LAMP');
  await expect(options).toHaveCount(1);
  await options.first().click();
  await expect(line.locator('#notes')).toHaveValue('new note');

  expect(requests).toBeGreaterThanOrEqual(3);
  await expect(line.locator('#cost')).toHaveValue('99');
});

test('Shift-Tab cancels navigation and a new search recovers after an error', async ({
  page,
}) => {
  await page.route('**/api/v1/products?**', async (route) => {
    const filter =
      new URL(route.request().url()).searchParams.get('filter') ?? '';
    if (filter === 'B-LAMP')
      return route.fulfill({ status: 503, json: { message: 'Test failure' } });
    return route.fulfill({
      json: {
        data: products.filter((product) =>
          product.product_key.includes(filter)
        ),
      },
    });
  });
  await login(page);
  await page.goto('/invoices/create');
  await page
    .getByRole('button', { name: 'Add Item', exact: true })
    .first()
    .click();
  const line = page.locator('#line-item-0');
  const input = line.locator('input[data-cy="comboboxInput"]');
  const options = line.locator('[data-combobox-element-id]');
  const alert = line.getByRole('alert');
  await input.click();
  await options.first().click();
  await expect(line.locator('#cost')).toHaveValue('10');
  await input.fill('B-LAMP');
  await expect(alert).toBeVisible();
  await input.press('ArrowDown');
  await input.press('Shift+Tab');
  await expect(input).toHaveValue('A-LAMP');
  await expect(alert).toBeHidden();
  await input.fill('B-LAMP');
  await expect(alert).toBeVisible();
  await input.fill('B-LAM');
  await expect(options).toHaveCount(1);
  await expect(alert).toHaveCount(0);
  await input.press('ArrowDown');
  await expect(input).toBeFocused();
  await expect(line.locator('#cost')).toHaveValue('10');
  await input.press('Enter');
  await expect(line.locator('#cost')).toHaveValue('75');
  await expect(line.locator('#notes')).toHaveValue('new note');
});

test('New Product dialog cancellation restores the committed key', async ({
  page,
}) => {
  await page.route('**/api/v1/products?**', (route) =>
    route.fulfill({ json: { data: products } })
  );
  await login(page);
  await page.goto('/invoices/create');
  await page
    .getByRole('button', { name: 'Add Item', exact: true })
    .first()
    .click();
  const line = page.locator('#line-item-0');
  const input = line.locator('input[data-cy="comboboxInput"]');
  await input.click();
  await line.locator('[data-combobox-element-id]').first().click();
  await expect(line.locator('#cost')).toHaveValue('10');
  await input.fill('B-LAMP');
  await line.getByTestId('combobox-action-button').click({ timeout: 2800 });
  const dialog = page.getByRole('dialog', { name: 'New Product', exact: true });
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(input).toHaveValue('A-LAMP');
  await expect(line.locator('#cost')).toHaveValue('10');
  await expect(line.locator('#notes')).toHaveValue('old note');
});

for (const timing of ['waiting', 'settled'] as const) {
  test(
    'negotiated price survives confirmation of the same key while ' + timing,
    async ({ page }) => {
      let release!: () => void;
      const hold = new Promise<void>((resolve) => {
        release = resolve;
      });
      let filtered = 0;
      let trackQueries = false;
      const queries: string[] = [];
      await page.route('**/api/v1/products?**', async (route) => {
        const term =
          new URL(route.request().url()).searchParams.get('filter') || '';
        if (trackQueries) queries.push(term);
        if (term === 'A-LAMP') {
          filtered++;
          await hold;
        }
        await route.fulfill({
          json: { data: products.filter((p) => p.product_key.includes(term)) },
        });
      });
      await login(page);
      await page.goto('/invoices/create');
      await page
        .getByRole('button', { name: 'Add Item', exact: true })
        .first()
        .click();
      const line = page.locator('#line-item-0');
      const input = line.locator('input[data-cy="comboboxInput"]');
      const options = line.locator('[data-combobox-element-id]');
      const cost = line.locator('#cost');
      const notes = line.locator('#notes');
      await input.click();
      await expect(options).toHaveCount(2);
      await options.first().click();
      await expect(input).toHaveValue('A-LAMP');
      await expect(cost).toHaveValue('10');
      await cost.fill('43');
      await notes.fill('Negotiated');
      await invalidateProducts(page);
      trackQueries = true;
      await input.click();
      await expect(cost).toHaveValue('43');
      await expect(notes).toHaveValue('Negotiated');
      await expect.poll(() => filtered).toBe(1);
      if (timing === 'waiting') await input.press('ArrowDown');
      const response = page.waitForResponse(
        (res) => new URL(res.url()).searchParams.get('filter') === 'A-LAMP'
      );
      release();
      await response;
      expect(queries).toEqual(['A-LAMP']);
      await expect(options).toHaveCount(1);
      if (timing === 'settled') await input.press('ArrowDown');
      await input.press('Enter');
      await expect(options).toHaveCount(0);
      await expect(input).toHaveValue('A-LAMP');
      await expect.soft(cost).toHaveValue('43', { timeout: 900 });
      await expect(notes).toHaveValue('Negotiated', { timeout: 900 });
    }
  );
}

test('negotiated price survives trailing space and backspace before confirming the same key', async ({
  page,
}) => {
  await page.route('**/api/v1/products?**', async (route) => {
    const term =
      new URL(route.request().url()).searchParams.get('filter') || '';
    await route.fulfill({
      json: { data: products.filter((p) => p.product_key.includes(term)) },
    });
  });
  await login(page);
  await page.goto('/invoices/create');
  await page
    .getByRole('button', { name: 'Add Item', exact: true })
    .first()
    .click();
  const line = page.locator('#line-item-0');
  const input = line.locator('input[data-cy="comboboxInput"]');
  const options = line.locator('[data-combobox-element-id]');
  const cost = line.locator('#cost');
  const notes = line.locator('#notes');
  await input.click();
  await expect(options).toHaveCount(2);
  await options.first().click();
  await expect(input).toHaveValue('A-LAMP');
  await cost.fill('43');
  await notes.fill('Negotiated');

  await input.click();
  await expect(options).toHaveCount(1);
  await input.fill('A-LAMP ');
  await input.press('Backspace');
  await expect(input).toHaveValue('A-LAMP');
  await expect(options).toHaveCount(1);
  await input.press('ArrowDown');
  await input.press('Enter');
  await expect(options).toHaveCount(0);
  await expect(input).toHaveValue('A-LAMP');
  await expect(cost).toHaveValue('43');
  await expect(notes).toHaveValue('Negotiated');
});

test('clearing an uncommitted product search resets the remote filter', async ({
  page,
}) => {
  const queries: string[] = [];
  await page.route('**/api/v1/products?**', async (route) => {
    const term =
      new URL(route.request().url()).searchParams.get('filter') || '';
    queries.push(term);
    await route.fulfill({
      json: { data: products.filter((p) => p.product_key.includes(term)) },
    });
  });
  await login(page);
  await page.goto('/invoices/create');
  await page
    .getByRole('button', { name: 'Add Item', exact: true })
    .first()
    .click();
  const line = page.locator('#line-item-0');
  const input = line.locator('input[data-cy="comboboxInput"]');
  const options = line.locator('[data-combobox-element-id]');
  await input.click();
  await expect(options).toHaveCount(2);
  await input.fill('B-LAMP');
  await expect(options).toHaveCount(1);

  queries.length = 0;
  await input.locator('..').getByRole('button').click();
  await expect(input).toHaveValue('');
  await invalidateProducts(page);
  await input.click();
  await expect(options).toHaveCount(2);
  expect(queries).toEqual(['']);
});
