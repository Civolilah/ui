import {
  request,
  type APIRequestContext,
  type Locator,
  type Page,
  type Response,
} from '@playwright/test';
import {
  getCompany,
  newApiRequestContext,
  resetUserReactSettings,
  type EntityType,
} from './api-helpers';
import { test as base, expect as baseExpect, uniqueName } from './fixtures';

const expect = baseExpect.configure({ timeout: 15_000 });

export const portalEndpoint = '/api/v1/one_time_token/temporary_url';

export const documentTypes = [
  { entity: 'invoice', path: 'invoices' },
  { entity: 'quote', path: 'quotes' },
  { entity: 'credit', path: 'credits' },
  { entity: 'recurring_invoice', path: 'recurring_invoices' },
  { entity: 'purchase_order', path: 'purchase_orders' },
] as const;

export type DocumentType = (typeof documentTypes)[number];

export interface PortalContact {
  id: string;
  contact_key: string;
  link: string;
  email: string;
}

export interface PortalParty {
  id: string;
  name: string;
  contacts: PortalContact[];
}

export interface PortalDocument {
  id: string;
  number: string;
  invitations: {
    key: string;
    link: string;
    client_contact_id?: string;
    vendor_contact_id?: string;
    viewed_date: string | null;
    sent_date: string | null;
  }[];
}

interface PortalFixture {
  request: APIRequestContext;
  settings: (changes: Record<string, unknown>) => Promise<void>;
  party: (vendor?: boolean) => Promise<PortalParty>;
  document: (type: DocumentType, party: PortalParty) => Promise<PortalDocument>;
}

// Use a real seeded account and restore its company after every case. No
// portal authentication, signed URLs or document responses are mocked here.
export const test = base.extend<{ portal: PortalFixture }>({
  portal: async ({ api, settingsGuard }, use) => {
    await settingsGuard.snapshot();
    await resetUserReactSettings(api.context, { quiet: true });
    const context = await newApiRequestContext({
      baseURL: api.context.baseUrl,
      extraHTTPHeaders: api.context.headers,
    });
    const { companyId, company } = await getCompany(api.context);
    let settings = { ...company.settings };

    const saveSettings = async (changes: Record<string, unknown>) => {
      settings = { ...settings, ...changes };
      const response = await context.put(`/api/v1/companies/${companyId}`, {
        data: {
          ...company,
          portal_mode: 'domain',
          portal_domain: api.context.baseUrl,
          settings,
        },
      });
      expect(response.ok(), await response.text()).toBe(true);
      expect((await response.json()).data.settings).toMatchObject(changes);
    };

    try {
      await saveSettings({
        enable_portal_key_login: false,
        portal_link_otp_after_days: 0,
        enable_client_portal: true,
        enable_client_portal_password: false,
        enable_client_portal_dashboard: true,
      });
      await use({
        request: context,
        settings: saveSettings,
        async party(vendor = false) {
          const type = vendor ? 'vendors' : 'clients';
          const name = uniqueName('portal-' + type);
          const response = await context.post(`/api/v1/${type}`, {
            data: {
              name,
              settings: vendor
                ? undefined
                : {
                    enable_client_portal: true,
                    enable_client_portal_password: false,
                    require_quote_signature: false,
                    show_accept_quote_terms: false,
                  },
              contacts: [0, 1].map((index) => ({
                first_name: `Portal ${index}`,
                last_name: 'Contact',
                email: `${name}-${index}@example.test`,
                send_email: true,
              })),
            },
          });
          expect(response.ok(), await response.text()).toBe(true);
          const party = (await response.json()).data as PortalParty;
          api.trackEntity(type, party.id);
          expect(party.contacts).toHaveLength(2);
          return party;
        },
        async document(type, party) {
          const blank = await context.get(`/api/v1/${type.path}/create`);
          expect(blank.ok(), await blank.text()).toBe(true);
          const response = await context.post(`/api/v1/${type.path}`, {
            data: {
              ...(await blank.json()).data,
              [type.entity === 'purchase_order' ? 'vendor_id' : 'client_id']:
                party.id,
              number: uniqueName('portal-document'),
              date: new Date().toISOString().slice(0, 10),
              invitations: party.contacts.map((contact) => ({
                [type.entity === 'purchase_order'
                  ? 'vendor_contact_id'
                  : 'client_contact_id']: contact.id,
              })),
              line_items: [
                {
                  product_key: 'Portal verification service',
                  quantity: 1,
                  cost: 10,
                  type_id: '1',
                },
              ],
            },
          });
          expect(response.ok(), await response.text()).toBe(true);
          const document = (await response.json()).data as PortalDocument;
          api.trackEntity(type.path as EntityType, document.id);
          expect(document.invitations).toHaveLength(2);
          return document;
        },
      });
    } finally {
      await context.dispose();
    }
  },
});

export async function openSignedPortal(
  page: Page,
  click: () => Promise<unknown>,
  target: { contact_key: string } | { entity: string; key: string },
  destination: RegExp,
  contactName = 'Portal 0 Contact'
) {
  const navigations: string[] = [];
  const recordNavigation = (response: Response) => {
    if (response.request().isNavigationRequest() && response.status() === 200) {
      navigations.push(response.url());
    }
  };
  page.context().on('response', recordNavigation);
  const responsePromise = page.waitForResponse(
    (response) =>
      response.url().endsWith(portalEndpoint) &&
      response.request().method() === 'POST'
  );
  const popupPromise = page.waitForEvent('popup');
  await click();
  const [response, popup] = await Promise.all([responsePromise, popupPromise]);
  try {
    expect(response.request().postDataJSON()).toEqual({
      context: 'portal',
      ...target,
    });
    expect(response.status(), await response.text()).toBe(200);
    const signedUrl = new URL((await response.text()).trim());
    expect(signedUrl.pathname).toMatch(/\/(client|vendor)\/invitation_login\//);
    expect(signedUrl.searchParams.get('signature')).toMatch(/^[a-f0-9]{64}$/);
    const lifetime =
      Number(signedUrl.searchParams.get('expires')) - Date.now() / 1000;
    expect(lifetime).toBeGreaterThan(240);
    expect(lifetime).toBeLessThanOrEqual(301);
    expect(signedUrl.searchParams.has('client_hash')).toBe(false);
    expect(signedUrl.searchParams.has('vendor_hash')).toBe(false);
    await expect(popup).toHaveURL(destination, { timeout: 20_000 });
    if ('entity' in target) {
      expect(
        navigations.some(
          (url) => new URL(url).searchParams.get('silent') === 'true'
        )
      ).toBe(true);
    }
    expect(await popup.evaluate(() => window.opener === null)).toBe(true);
    await expect(popup.locator('main')).toBeVisible();
    await expect(
      popup.getByRole('button', { name: contactName, exact: true })
    ).toBeVisible();
    return signedUrl.toString();
  } finally {
    page.context().off('response', recordNavigation);
    await popup.close();
  }
}

export function documentDestination(
  type: DocumentType,
  document: PortalDocument,
  key: string
) {
  // Existing document views replace the address using history.pushState.
  // openSignedPortal separately verifies the actual silent HTTP navigation.
  return ['invoice', 'quote', 'credit'].includes(type.entity)
    ? new RegExp(
        `/client/(${type.path}/${document.id}.*silent=true|${type.entity}/${key})$`
      )
    : new RegExp(
        `/${type.entity === 'purchase_order' ? 'vendor' : 'client'}/${type.path}/${document.id}.*silent=true`
      );
}

export async function openSlider(page: Page, path: string, marker: string) {
  await page.goto(`/${path}`);
  const row = page.locator('tbody tr').filter({ hasText: marker });
  await expect(row).toHaveCount(1);
  // Cell padding opens the slider; clicking the link goes to the edit page.
  await row
    .locator('td')
    .nth(1)
    .click({ position: { x: 3, y: 3 } });
  const slider = page.getByRole('dialog');
  await expect(slider.locator('form')).toBeVisible();
  await expect(slider).toContainText(marker);
  return slider;
}

export async function expectCopiedLink(
  page: Page,
  click: () => Promise<unknown>,
  expected: string
) {
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async (value: string) => {
          document.documentElement.dataset.portalCopiedLink = value;
        },
      },
    });
    delete document.documentElement.dataset.portalCopiedLink;
  });
  await click();
  await expect(page.locator('html')).toHaveAttribute(
    'data-portal-copied-link',
    expected
  );
  const url = new URL(expected);
  for (const parameter of [
    'silent',
    'client_hash',
    'vendor_hash',
    'signature',
  ]) {
    expect(url.searchParams.has(parameter)).toBe(false);
  }
}

export function settingRow(page: Page, label: string): Locator {
  return page
    .locator('dt')
    .filter({ has: page.getByText(label, { exact: true }) })
    .locator('..');
}

export { expect };
