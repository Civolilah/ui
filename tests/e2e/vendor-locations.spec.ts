import type { Page } from '@playwright/test';
import { expect, resetAccountBeforeAll, test, uniqueName } from './fixtures';
import { login } from './helpers';

resetAccountBeforeAll();

const tabs = (page: Page) => page.locator('[data-cy="tabs"]').first();

async function saveLocation(page: Page, name: string) {
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox').first().fill(name);
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText(name, { exact: true })).toBeVisible();
}

async function addLocation(page: Page, name: string) {
  await page.getByText('Add Location', { exact: true }).click();
  await saveLocation(page, name);
}

const details = {
  contacts: [{ first_name: 'Original', email: 'office@example.com' }],
};

for (const entity of ['vendors', 'clients'] as const) {
  test(`${entity} retain unsaved edits through location changes`, async ({
    page,
    api,
  }) => {
    const record = await api.createEntity(entity, {
      ...details,
      name: uniqueName(entity),
    });
    await login(page);
    await page.goto(`/${entity}/${record.id}/edit`);
    const contact = page.locator('#first_name_0');
    await contact.fill('Revised');
    if (entity === 'vendors')
      await page.locator('#name').fill('Revised vendor');
    await tabs(page).getByText('Locations').click();
    await addLocation(page, 'East depot');
    const actions = page
      .locator('div.min-h-48')
      .filter({ hasText: 'East depot' })
      .locator('svg');
    await actions.first().click();
    await saveLocation(page, 'West depot');
    await tabs(page).getByText('Edit', { exact: true }).click();
    await expect(contact).toHaveValue('Revised');
    if (entity === 'vendors')
      await expect(page.locator('#name')).toHaveValue('Revised vendor');
    await tabs(page).getByText('Locations').click();
    await page
      .locator('div.min-h-48')
      .filter({ hasText: 'West depot' })
      .locator('svg')
      .last()
      .click();
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByText('West depot')).toBeHidden();
    await tabs(page).getByText('Edit', { exact: true }).click();
    await expect(contact).toHaveValue('Revised');
  });
}

test('purchase order saves and changes a vendor location', async ({
  page,
  api,
}) => {
  const vendor = await api.createEntity('vendors', {
    ...details,
    name: uniqueName('supplier'),
  });
  await login(page);
  await page.goto(`/vendors/${vendor.id}/locations`);
  await addLocation(page, 'North depot');
  await addLocation(page, 'South depot');
  await page.goto(`/purchase_orders/create?vendor=${vendor.id}`);
  const location = page
    .getByText('Location', { exact: true })
    .locator('..')
    .locator('..')
    .getByRole('combobox');
  await location.fill('North depot');
  await location.press('Enter');
  await expect(page.getByText('North depot', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Vendor', exact: true }).click();
  await expect(location).toBeHidden();
  const vendorInput = page.getByRole('combobox', {
    name: 'Vendor',
    exact: true,
  });
  await vendorInput.click();
  await vendorInput.fill(String(vendor.name));
  await page.getByRole('option', { name: String(vendor.name) }).click();
  await expect(location).toBeVisible();
  await expect(page.getByText('North depot', { exact: true })).toBeHidden();
  await location.fill('North depot');
  await location.press('Enter');
  const save = page.getByRole('button', { name: 'Save', exact: true });
  const created = page.waitForResponse(
    (r) =>
      r.url().includes('/api/v1/purchase_orders') &&
      r.request().method() === 'POST'
  );
  await save.click();
  const response = await created;
  expect(response.ok()).toBeTruthy();
  const { data } = await response.json();
  api.trackEntity('purchase_orders', data.id);
  await page.goto(`/purchase_orders/${data.id}/edit`);
  await expect(page.getByText('North depot', { exact: true })).toBeVisible();
  await location.fill('South depot');
  await location.press('Enter');
  await save.click();
  await expect(
    page.getByText('Successfully updated purchase order')
  ).toBeVisible();
  await page.reload();
  await expect(page.getByText('South depot', { exact: true })).toBeVisible();
});

test('vendor document upload retains unsaved edits', async ({ page, api }) => {
  const vendor = await api.createEntity('vendors', {
    ...details,
    name: uniqueName('supplier'),
  });
  await login(page);
  await page.goto(`/vendors/${vendor.id}/edit`);
  await page.locator('#name').fill('Revised vendor');
  await page.locator('#first_name_0').fill('Revised');
  await tabs(page).getByText('Documents').click();
  await page
    .locator('input[type="file"]')
    .first()
    .setInputFiles('./tests/assets/images/test-image.png');
  await expect(
    page.getByText('test-image.png', { exact: true }).first()
  ).toBeVisible();
  await tabs(page).getByText('Edit', { exact: true }).click();
  await expect(page.locator('#name')).toHaveValue('Revised vendor');
  await expect(page.locator('#first_name_0')).toHaveValue('Revised');
});

test('new vendor keeps its draft and requires saving before adding locations or documents', async ({
  page,
}) => {
  await login(page);
  await page.goto('/vendors/create');
  await page.locator('#name').fill('Draft vendor');
  await tabs(page).getByText('Settings').click();
  await expect(page.getByText('Public Notes', { exact: true })).toBeVisible();
  await tabs(page).getByText('Documents').click();
  await expect(
    page.getByText('Save the record to upload documents.')
  ).toBeVisible();
  await tabs(page).getByText('Locations').click();
  await expect(page.getByText('Save to add locations.')).toBeVisible();
  await tabs(page).getByText('Create', { exact: true }).click();
  await expect(page.locator('#name')).toHaveValue('Draft vendor');
});
