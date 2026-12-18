import { documentKinds } from './document-isolation-helpers';
import { expect, test } from './fixtures';
import { login } from './helpers';

// All changes stay in drafts. Use different prices and costs so an incorrect
// mapping on a purchase order cannot pass a sales-document assertion.
const products = [
  {
    id: 'first',
    product_key: 'LAMP',
    notes: 'First line',
    price: 51,
    cost: 33,
    quantity: 1,
    tax_id: '1',
  },
  {
    id: 'second',
    product_key: 'XL  + 42',
    notes: 'Second line',
    price: 87,
    cost: 64,
    quantity: 1,
    tax_id: '1',
  },
];

for (const { type, label } of documentKinds) {
  test(`${label} keeps product selections and amounts isolated across rows`, async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const amount = type === 'purchase_orders' ? 'cost' : 'price';
    const term = 'XL + 42';
    const queries: string[] = [];
    await page.route('**/api/v1/products?**', (route) => {
      const params = new URL(route.request().url()).searchParams;
      const filter = params.get('filter') ?? '';
      queries.push(filter);
      // Match the API's whitespace-tolerant search and preserve the stored key.
      const data = products.filter((product) =>
        product.product_key.replace(/\s+/g, ' ').includes(filter)
      );
      return route.fulfill({ json: { data } });
    });

    await login(page);
    await page.goto(`/${type}/create`);
    const add = page
      .getByRole('button', { name: 'Add Item', exact: true })
      .first();
    const field = 'input[data-cy="comboboxInput"]';
    const first = page.locator('#line-item-0');
    const second = page.locator('#line-item-1');
    await add.click();
    await first.locator(field).click();
    await first
      .locator('[data-combobox-element-id]')
      .filter({ hasText: products[0].notes })
      .click();
    await expect(first.locator('#cost')).toHaveValue(
      String(products[0][amount])
    );
    await expect(first.locator('#notes')).toHaveValue(products[0].notes);

    // A later selection must preserve manual edits to the first row.
    await first.locator('#cost').fill('19');
    await first.locator('#notes').fill('Negotiated first line');
    await add.click();
    const input = second.locator(field);
    await input.fill(term);
    await input.press('ArrowDown');
    const matches = second.locator('[data-combobox-element-id]');
    await expect(matches).toHaveCount(1);
    await expect(matches.first()).toContainText(products[1].notes);
    await input.press('Enter');
    await expect(input).toHaveValue(products[1].product_key);
    await expect(second.locator('#cost')).toHaveValue(
      String(products[1][amount])
    );
    await expect(second.locator('#notes')).toHaveValue(products[1].notes);
    expect(queries).toContain(term);
    await expect(first.locator(field)).toHaveValue(products[0].product_key);
    await expect(first.locator('#cost')).toHaveValue('19');
    await expect(first.locator('#notes')).toHaveValue('Negotiated first line');
    expect(errors).toEqual([]);
  });
}

test('Add Item finds a new key despite four notes matches and adds the returned price to the draft', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const target = {
    ...products[1],
    product_key: 'KIT  42',
    tax_name1: '',
    tax_name2: '',
    tax_name3: '',
    tax_rate1: 0,
    tax_rate2: 0,
    tax_rate3: 0,
    custom_value1: '',
    custom_value2: '',
    custom_value3: '',
    custom_value4: '',
  };
  const catalog = [
    ...Array.from({ length: 249 }, (_, i) => ({
      ...products[0],
      id: `part-${i}`,
      product_key: i < 4 ? `Adapter ${i}` : `Bracket ${i}`,
      notes: i < 4 ? 'Fits KIT 42' : '',
    })),
    target,
  ];
  const term = 'KIT 42';
  let release!: () => void;
  const waiting = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/api/v1/products?**', async (route) => {
    const filter =
      new URL(route.request().url()).searchParams.get('filter') ?? '';
    if (filter === term) await waiting;
    const data = catalog.filter(
      (p) =>
        p.product_key.replace(/\s+/g, ' ').includes(filter) ||
        p.notes.includes(filter)
    );
    return route.fulfill({ json: { data } });
  });

  await login(page);
  await page.goto('/invoices/create');
  await page.locator('.fixed.right-10.bottom-10').click();
  const dialog = page.getByRole('dialog', { name: 'Add Item', exact: true });
  const input = dialog.locator('input[data-cy="comboboxInput"]');
  const options = dialog.locator('[data-combobox-element-id]');
  const addToDraft = dialog.getByRole('button', { name: 'Save', exact: true });
  await input.click();
  await expect(options).toHaveCount(250);
  await input.fill('Adapter');
  await expect(options).toHaveCount(4);

  // All four previous rows match by notes. The API can also match a key
  // with different whitespace. Don't commit a stale adapter while it responds.
  const lookup = page.waitForRequest((request) => {
    const url = new URL(request.url());
    return (
      url.pathname.endsWith('/api/v1/products') &&
      url.searchParams.get('filter') === term
    );
  });
  await input.fill(term);
  await lookup;
  await page.setViewportSize({ width: 1050, height: 720 });
  await expect(options).toHaveCount(0);
  await input.press('ArrowDown');
  await input.press('Enter');
  await expect(addToDraft).toBeDisabled();
  release();
  await expect(options).toHaveCount(5);
  await expect(addToDraft).toBeDisabled();
  await options.filter({ hasText: target.notes }).click();
  await expect(input).toHaveValue('');
  await input.click();
  await expect(options).toHaveCount(249);
  await expect(options.filter({ hasText: target.notes })).toHaveCount(0);
  // Escape dismisses the entire Add Item dialog.
  await dialog.getByRole('heading', { name: 'Add Item', exact: true }).click();
  await expect(options).toHaveCount(0);
  await expect(dialog.getByText(target.notes, { exact: true })).toBeVisible();
  await expect(addToDraft).toBeEnabled();
  await addToDraft.click();
  await expect(dialog).toBeHidden();
  expect(errors).toEqual([]);
  const line = page.locator('#line-item-0');
  await expect(line.locator('input[data-cy="comboboxInput"]')).toHaveValue(
    target.product_key
  );
  await expect(line.locator('#cost')).toHaveValue(String(target.price));
  await expect(line.locator('#notes')).toHaveValue(target.notes);
  await expect(page.locator('#line-item-1')).toHaveCount(0);
});
