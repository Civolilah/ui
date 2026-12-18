import { expect, type Page, test } from '@playwright/test';

const fixture = '/tests/e2e/fixtures/combobox/index.html?selector=';
const contact = (key: string) => ({
  id: `id-${key}`,
  contact_key: key,
  first_name: key,
  email: `${key}@example.test`,
});

async function openSignatories(page: Page, refreshed?: string[]) {
  const initial = ['Ada', 'Ben', 'existing', 'assigned'];
  let release!: () => void;
  const navigation = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/api/v1/clients?**', async (route) => {
    const filter = new URL(route.request().url()).searchParams.get('filter');
    if (filter && refreshed) await navigation;
    const names = filter && refreshed ? refreshed : initial;
    const client = { id: 'c1', name: 'Acme', contacts: names.map(contact) };
    return route.fulfill({ json: { data: [client] } });
  });
  await page.goto(fixture + 'signatories');
  const input = page.getByRole('textbox');
  await input.click();
  // The popover is portalled outside the form.
  const rows = page.locator('[data-combobox-element-id]');
  await expect(rows).toHaveText([
    'Ada (Ada@example.test) - Acme',
    'Ben (Ben@example.test) - Acme',
    'Internal Reviewer',
  ]);
  if (refreshed) {
    await input.fill('acme');
    await expect(rows).toHaveCount(2);
    await input.press('ArrowDown');
    release();
  }
  return { input, rows, selection: page.locator('output') };
}

test('signatories exclude assigned contacts and preserve contact metadata on click', async ({
  page,
}) => {
  const { rows, selection } = await openSignatories(page);
  await rows.filter({ hasText: 'Ben' }).click();
  await expect(rows).toHaveCount(0);
  expect(JSON.parse(await selection.innerText())).toMatchObject({
    id: 'contact|Ben',
    type: 'contact',
    entity: { id: 'contact|Ben', client_id: 'c1', email: 'Ben@example.test' },
    metadata: { id: 'c1', contact_key: 'Ben' },
  });
});

test('signatories keep keyboard selection on the same contact when results reorder', async ({
  page,
}) => {
  const { input, rows, selection } = await openSignatories(page, [
    'Ben',
    'Ada',
  ]);
  await expect(rows.first()).toContainText('Ben');
  await input.press('Enter');
  await expect(rows).toHaveCount(0);
  expect(JSON.parse(await selection.innerText())).toMatchObject({
    id: 'contact|Ada',
    metadata: { contact_key: 'Ada' },
  });
});

test('signatories require fresh navigation if the highlighted contact disappears', async ({
  page,
}) => {
  const { input, rows, selection } = await openSignatories(page, ['Ben']);
  await expect(rows).toHaveCount(1);
  await input.press('Enter');
  await expect(selection).toBeEmpty();
  await input.press('ArrowDown');
  await input.press('Enter');
  await expect(rows).toHaveCount(0);
  expect(JSON.parse(await selection.innerText()).id).toBe('contact|Ben');
});

test('signatories match internal users case-insensitively and return the user ID', async ({
  page,
}) => {
  const { input, rows, selection } = await openSignatories(page);
  await input.fill('REVIEWER');
  await expect(rows).toHaveText(['Internal Reviewer']);
  await input.press('ArrowDown');
  await input.press('Enter');
  await expect(rows).toHaveCount(0);
  expect(JSON.parse(await selection.innerText())).toEqual({
    id: 'reviewer',
    type: 'user',
    entity: { id: 'reviewer' },
  });
});

test('Escape and the create-client action close the portal without selecting a contact', async ({
  page,
}) => {
  const { input, rows, selection } = await openSignatories(page);
  await input.press('ArrowDown');
  await input.press('Escape');
  await expect(rows).toHaveCount(0);
  await input.blur();
  await input.focus();
  await page.getByTestId('combobox-action-button').click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(rows).toHaveCount(0);
  await expect(selection).toBeEmpty();
});

const vendors = [
  { id: 'one', name: 'First Supply' },
  { id: 'excluded', name: 'Excluded Supply' },
];
const distantVendor = { id: 'remote', name: 'West Supply' };

async function openVendors(page: Page, selected = '') {
  const queries: URLSearchParams[] = [];
  await page.route('**/api/v1/vendors?**', (route) => {
    const params = new URL(route.request().url()).searchParams;
    queries.push(params);
    const data =
      params.get('with') === distantVendor.id
        ? [...vendors, distantVendor]
        : params.get('filter') === 'West'
          ? [distantVendor]
          : vendors;
    return route.fulfill({ json: { data } });
  });
  await page.goto(fixture + 'vendors&vendor=' + selected);
  return { input: page.getByRole('combobox'), queries };
}

test('non-product queries resolve an existing ID outside the first page and restore the sorted list on clear', async ({
  page,
}) => {
  const { input, queries } = await openVendors(page, distantVendor.id);
  await expect(input).toHaveValue(distantVendor.name);
  expect(queries[0].get('sort')).toBe('name|asc');
  const lookup = queries.find((q) => q.get('with') === distantVendor.id);
  expect(lookup).toBeDefined();
  expect(lookup?.has('sort')).toBe(false);
  await page.getByRole('button').click();
  await expect(input).toHaveValue('');
  await input.click();
  await expect(page.getByRole('option')).toHaveText(['First Supply']);
  await page.getByRole('option').click();
  await expect(page.locator('output')).toHaveText('one');
  await expect(input).toHaveValue('First Supply');
});

test('non-product selection falls back to the API when local filtering misses', async ({
  page,
}) => {
  const { input, queries } = await openVendors(page);
  await input.click();
  await expect(page.getByRole('option')).toHaveText(['First Supply']);
  await input.fill('West');
  await expect(page.getByRole('option')).toHaveText([distantVendor.name]);
  expect(queries.some((q) => q.get('filter') === 'West')).toBe(true);
  await input.press('ArrowDown');
  await input.press('Enter');
  await expect(page.locator('output')).toHaveText(distantVendor.id);
  await expect(input).toHaveValue(distantVendor.name);
});

test('the static tax category selector filters locally and keeps its selection after Escape', async ({
  page,
}) => {
  await page.goto(fixture + 'tax');
  const input = page.getByRole('combobox');
  await input.click();
  await input.fill('serv');
  await expect(page.getByRole('option')).toHaveCount(1);
  await page.getByRole('option').click();
  await expect(page.locator('output')).toHaveText('2');
  await input.click();
  await input.fill('ship');
  await expect(page.getByRole('option')).toHaveCount(1);
  await input.press('Escape');
  await expect(page.locator('output')).toHaveText('2');
  await expect(input).toHaveValue(/services/i);
});
