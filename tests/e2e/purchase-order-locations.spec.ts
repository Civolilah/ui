import type { Page } from '@playwright/test';
import { resetUserReactSettings } from './api-helpers';
import { documentKinds, startSession } from './document-isolation-helpers';
import { type ApiFixture, test as base, expect, uniqueName } from './fixtures';
import { login } from './helpers';

interface Supplier {
  id: string;
  name: string;
  email: string;
  contactId: string;
  locations: { id: string; name: string }[];
}

const test = base.extend<{
  supplier: (count?: number) => Promise<Supplier>;
}>({
  supplier: async ({ api, request }, use) => {
    const { baseUrl, headers } = api.context;
    const endpoint = baseUrl + '/api/v1/locations';
    const ids: string[] = [];

    await use(async (count = 1) => {
      const name = uniqueName('supplier');
      const email = name + '@example.com';
      const vendor = await api.createEntity('vendors', {
        name,
        contacts: [{ first_name: name, email, send_email: true }],
      });
      const locations: Supplier['locations'] = [];
      for (let i = 0; i < count; i++) {
        const response = await request.post(endpoint, {
          headers,
          data: { vendor_id: vendor.id, name: uniqueName('depot') },
        });
        await expect(response).toBeOK();
        const { data } = await response.json();
        ids.push(data.id);
        locations.push(data);
      }
      return {
        id: vendor.id as string,
        name,
        email,
        contactId: (vendor.contacts as { id: string }[])[0].id,
        locations,
      };
    });

    for (const id of ids) {
      await request.delete(endpoint + '/' + id, { headers });
    }
  },
});

const locationField = (page: Page) =>
  page
    .getByText('Location', { exact: true })
    .locator('../..')
    .getByRole('combobox');

async function chooseLocation(page: Page, name: string) {
  const input = locationField(page);
  await input.fill(name);
  await input.press('Enter');
  await expect(page.getByText(name, { exact: true })).toBeVisible();
}

async function switchVendor(page: Page, vendor: Supplier) {
  await page.getByRole('button', { name: 'Vendor', exact: true }).click();
  await expect(locationField(page)).toBeHidden();
  const input = page.getByRole('combobox', { name: 'Vendor', exact: true });
  await input.click();
  await input.fill(vendor.name);
  await page.getByRole('option', { name: vendor.name }).click();
  await expect(page.getByText(vendor.email, { exact: true })).toBeVisible();
}

test('purchase order saves and updates its vendor location', async ({
  page,
  supplier,
  api,
}) => {
  const vendor = await supplier(2);
  const [first, second] = vendor.locations;
  await login(page);
  await page.goto('/purchase_orders/create?vendor=' + vendor.id);
  await chooseLocation(page, first.name);
  const save = page.getByRole('button', { name: 'Save', exact: true });
  const data = await saveAndCheckVendor(page, api, vendor, first.id);
  expect(data.location_id).toBe(first.id);
  await page.goto('/purchase_orders/' + data.id + '/edit');
  await expect(page.getByText(first.name, { exact: true })).toBeVisible();
  await chooseLocation(page, second.name);
  await save.click();
  await expect(
    page.getByText('Successfully updated purchase order')
  ).toBeVisible();
  await page.reload();
  await expect(page.getByText(second.name, { exact: true })).toBeVisible();
});

test('switching to a vendor with no locations clears the previous location', async ({
  page,
  supplier,
  api,
}) => {
  const first = await supplier();
  const next = await supplier(0);
  await login(page);
  await page.goto('/purchase_orders/create?vendor=' + first.id);
  await chooseLocation(page, first.locations[0].name);
  await switchVendor(page, next);
  await expect(locationField(page)).toBeHidden();
  await saveAndCheckVendor(page, api, next, '');
});

test('a late vendor response cannot replace the current location or invitations', async ({
  page,
  supplier,
  api,
}) => {
  const first = await supplier();
  const next = await supplier();
  await login(page);
  const path = '/api/v1/vendors/' + first.id;
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const started = page.waitForRequest(
    (request) => new URL(request.url()).pathname === path
  );
  await page.route(
    (url) => url.pathname === path,
    async (route) => {
      const response = await route.fetch();
      await gate;
      await route.fulfill({ response });
    }
  );
  const finished = page.waitForEvent(
    'requestfinished',
    (request) => new URL(request.url()).pathname === path
  );
  try {
    await page.goto('/purchase_orders/create?vendor=' + first.id);
    await started;
    await expect(
      page.getByRole('combobox', { name: 'Vendor', exact: true })
    ).toHaveValue(first.name);
    await switchVendor(page, next);
    await chooseLocation(page, next.locations[0].name);
  } finally {
    release();
  }
  await finished;
  // Let React commit any updates scheduled by the delayed response before saving.
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
      )
  );
  await expect(
    page.getByText(next.locations[0].name, { exact: true })
  ).toBeVisible();
  await expect(page.getByText(first.email, { exact: true })).toBeHidden();
  await saveAndCheckVendor(page, api, next, next.locations[0].id);
});

async function saveAndCheckVendor(
  page: Page,
  api: ApiFixture,
  vendor: Supplier,
  locationId: string
) {
  const created = page.waitForResponse(
    (r) =>
      new URL(r.url()).pathname === '/api/v1/purchase_orders' &&
      r.request().method() === 'POST'
  );
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  const response = await created;
  expect(response.ok()).toBe(true);
  const { data } = await response.json();
  api.trackEntity('purchase_orders', data.id);
  expect(response.request().postDataJSON()).toMatchObject({
    vendor_id: vendor.id,
    location_id: locationId,
    invitations: [{ vendor_contact_id: vendor.contactId }],
  });
  return data;
}

test.describe('purchase order cloning', () => {
  test.describe.configure({ timeout: 60000 });

  test.beforeEach(async ({ page, api }) => {
    await startSession(page, api);
  });

  test.afterEach(async ({ api }) => {
    await resetUserReactSettings(api.context, { quiet: true });
  });

  for (const { label, type: entity } of documentKinds) {
    test(`clone to ${label} uses only locations valid for the destination`, async ({
      page,
      supplier,
      api,
    }) => {
      const vendor = await supplier();
      const location = vendor.locations[0];
      const order = await api.createEntity('purchase_orders', {
        vendor_id: vendor.id,
        location_id: location.id,
      });
      expect(order.location_id).toBe(location.id);
      await page.goto('/purchase_orders/' + order.id + '/edit');
      await expect(page.getByText(location.name, { exact: true })).toBeVisible({
        timeout: 15000,
      });
      await page.locator('[data-cy="chevronDownButton"]').first().click();
      await page.getByRole('button', { name: /^clone to$/i }).click();
      await page
        .getByRole('dialog')
        .getByRole('button', { name: label, exact: true })
        .click();
      await page.waitForURL('**/' + entity + '/create?action=clone');
      if (entity === 'purchase_orders') {
        await expect(
          page.getByText(location.name, { exact: true })
        ).toBeVisible();
        await saveAndCheckVendor(page, api, vendor, location.id);
        return;
      }
      const client = await api.createEntity('clients', {
        name: uniqueName('client'),
      });
      const input = page.getByRole('combobox', { name: 'Client', exact: true });
      await input.click();
      await input.fill(String(client.name));
      await page.getByRole('option', { name: String(client.name) }).click();
      const path = '/api/v1/' + entity;
      // Inspect the outgoing clone without creating a live client document.
      await page.route(
        (url) => url.pathname === path,
        (route) =>
          route.request().method() === 'POST'
            ? route.fulfill({
                status: 422,
                json: { message: 'Test save', errors: {} },
              })
            : route.continue()
      );
      const submitted = page.waitForRequest(
        (r) => r.method() === 'POST' && new URL(r.url()).pathname === path
      );
      await page.getByRole('button', { name: 'Save', exact: true }).click();
      expect((await submitted).postDataJSON()).toMatchObject({
        client_id: client.id,
        location_id: '',
      });
    });
  }
});
