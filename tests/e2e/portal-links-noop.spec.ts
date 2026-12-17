import { login } from './helpers';
import {
  documentTypes,
  expect,
  openSlider,
  portalEndpoint,
  test,
} from './portal-links-helpers';

test.setTimeout(60_000);

for (const target of ['contact', 'document'] as const) {
  test(`an empty ${target} key opens no popup and makes no token request`, async ({
    page,
    context,
    portal,
  }) => {
    const client = await portal.party();
    const document =
      target === 'document'
        ? await portal.document(documentTypes[0], client)
        : undefined;
    const path = document ? `invoices/${document.id}` : `clients/${client.id}`;
    // Missing keys can occur before an invitation is saved. Keep the real API
    // response and remove only the key needed to exercise the UI guard.
    await page.route(new RegExp(`/api/v1/${path}(?:\\?|$)`), async (route) => {
      const response = await route.fetch();
      const json = await response.json();
      if (document) json.data.invitations[0].key = '';
      else json.data.contacts[0].contact_key = '';
      await route.fulfill({ response, json });
    });
    await login(page);
    const control = document
      ? (await openSlider(page, 'invoices', document.number)).getByText(
          'View Portal',
          { exact: true }
        )
      : page
          .getByRole('button', { name: 'Client Portal', exact: true })
          .first();
    if (!document) await page.goto(`/clients/${client.id}`);
    await expect(control).toBeVisible();
    await page.evaluate(() => {
      const original = window.open.bind(window);
      window.open = (...args) => {
        window.document.documentElement.dataset.portalUnexpectedPopup = 'true';
        return original(...args);
      };
    });
    let requests = 0;
    page.on('request', (request) => {
      if (request.url().endsWith(portalEndpoint)) requests++;
    });
    await control.click();
    expect(requests).toBe(0);
    await expect(page.locator('html')).not.toHaveAttribute(
      'data-portal-unexpected-popup',
      'true'
    );
    expect(context.pages()).toHaveLength(1);
  });
}
