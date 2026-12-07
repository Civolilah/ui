import { type Page } from '@playwright/test';
import { login } from './helpers';
import {
  documentDestination,
  documentTypes,
  expect,
  expectCopiedLink,
  openSignedPortal,
  openSlider,
  portalEndpoint,
  settingRow,
  test,
} from './portal-links-helpers';

test.describe('Secure portal links', () => {
  test.setTimeout(90_000);

  test.beforeEach(async ({ context }) => {
    // PDF rendering is unrelated to portal handoff and can invoke an external
    // renderer. The document page, session and API requests remain real.
    await context.route('**/client/showBlob/**', (route) => route.abort());
    await context.route('**/vendor/showBlob/**', (route) => route.abort());
  });

  for (const type of documentTypes) {
    test(`${type.entity}: contact selectors, actions, slider and copied links`, async ({
      page,
      portal,
    }) => {
      const vendor = type.entity === 'purchase_order';
      const party = await portal.party(vendor);
      const document = await portal.document(type, party);
      // Signed inspection must still work with key login disabled and OTP on.
      await portal.settings({ portal_link_otp_after_days: 1 });
      await login(page);
      await page.goto(`/${type.path}/${document.id}/edit`);
      const links = page.getByRole('button', {
        name: 'View in Portal',
        exact: true,
      });
      await expect(links).toHaveCount(2);

      for (const [index, contact] of party.contacts.entries()) {
        const invitation = document.invitations.find(
          (item) =>
            (vendor ? item.vendor_contact_id : item.client_contact_id) ===
            contact.id
        )!;
        await openSignedPortal(
          page,
          () => links.nth(index).click(),
          {
            entity: type.entity,
            key: invitation.key,
          },
          documentDestination(type, document, invitation.key),
          `Portal ${index} Contact`
        );
        const container = links.nth(index).locator('..').locator('..');
        await expectCopiedLink(
          page,
          () => container.locator('button').last().click(),
          invitation.link
        );
      }

      const first = document.invitations[0];
      const slider = await openSlider(page, type.path, document.number);
      await openSignedPortal(
        page,
        () => slider.getByText('View Portal', { exact: true }).click(),
        {
          entity: type.entity,
          key: first.key,
        },
        documentDestination(type, document, first.key)
      );
      await expectCopiedLink(
        page,
        () => slider.getByText('Copy Link', { exact: true }).click(),
        first.link
      );

      if (type.entity !== 'recurring_invoice') {
        await page.goto(`/${type.path}`);
        const row = page
          .locator('tbody tr')
          .filter({ hasText: document.number });
        await row.getByRole('button', { name: 'Actions', exact: true }).click();
        await openSignedPortal(
          page,
          () =>
            page
              .locator('[data-tippy-root]:visible')
              .getByText(vendor ? 'Vendor Portal' : 'Client Portal', {
                exact: true,
              })
              .click(),
          {
            entity: type.entity,
            key: first.key,
          },
          documentDestination(type, document, first.key)
        );
      }

      const refreshed = await portal.request.get(
        `/api/v1/${type.path}/${document.id}`
      );
      expect(refreshed.ok()).toBe(true);
      const invitations = (await refreshed.json()).data.invitations;
      expect(
        invitations.map(
          (item: { viewed_date: string | null }) => item.viewed_date
        )
      ).toEqual(document.invitations.map((item) => item.viewed_date));
      await expect(page.locator('[data-cy="navigationBar"]')).toBeVisible();
    });
  }

  for (const surface of ['show', 'slider', 'action'] as const) {
    test(`client ${surface}: signed contact handoff and regular copied links`, async ({
      page,
      portal,
    }) => {
      const client = await portal.party();
      await login(page);
      if (surface === 'action') {
        await page.goto('/clients');
        const row = page.locator('tbody tr').filter({ hasText: client.name });
        await row.getByRole('button', { name: 'Actions', exact: true }).click();
        await openSignedPortal(
          page,
          () =>
            page
              .locator('[data-tippy-root]:visible')
              .getByText('Client Portal', { exact: true })
              .click(),
          {
            contact_key: client.contacts[0].contact_key,
          },
          /\/client\/dashboard/
        );
        return;
      }
      const container =
        surface === 'slider'
          ? await openSlider(page, 'clients', client.name)
          : page.getByRole('main');
      if (surface === 'show') await page.goto(`/clients/${client.id}`);
      const links = container.getByRole('button', {
        name: 'Client Portal',
        exact: true,
      });
      await expect(links).toHaveCount(2);
      for (const [index, contact] of client.contacts.entries()) {
        await openSignedPortal(
          page,
          () => links.nth(index).click(),
          {
            contact_key: contact.contact_key,
          },
          /\/client\/dashboard/,
          `Portal ${index} Contact`
        );
        const linkContainer = links.nth(index).locator('..').locator('..');
        await expectCopiedLink(
          page,
          () => linkContainer.locator('button').last().click(),
          contact.link
        );
      }
    });
  }

  test('copied contact link respects the company key-login setting', async ({
    browser,
    page,
    portal,
  }) => {
    const client = await portal.party();
    const contact = client.contacts[0];
    await login(page);
    await page.goto(`/clients/${client.id}`);
    const link = page
      .getByRole('button', { name: 'Client Portal', exact: true })
      .first();
    await expectCopiedLink(
      page,
      () => link.locator('..').locator('..').locator('button').last().click(),
      contact.link
    );
    for (const enabled of [false, true]) {
      await portal.settings({ enable_portal_key_login: enabled });
      const guest = await browser.newContext();
      try {
        const visitor = await guest.newPage();
        await visitor.goto(contact.link);
        await expect(visitor).toHaveURL(
          enabled ? /\/client\/(dashboard|invoices)/ : /\/client\/login/
        );
      } finally {
        await guest.close();
      }
    }
  });

  test('signed handoff rejects a tampered signature', async ({
    browser,
    page,
    portal,
  }) => {
    const client = await portal.party();
    await login(page);
    await page.goto(`/clients/${client.id}`);
    const signedUrl = await openSignedPortal(
      page,
      () =>
        page
          .getByRole('button', { name: 'Client Portal', exact: true })
          .first()
          .click(),
      {
        contact_key: client.contacts[0].contact_key,
      },
      /\/client\/dashboard/
    );
    const guest = await browser.newContext();
    try {
      const visitor = await guest.newPage();
      const tampered = new URL(signedUrl);
      tampered.searchParams.set('signature', '0'.repeat(64));
      expect((await visitor.goto(tampered.toString()))?.status()).toBe(403);
      await visitor.goto(new URL('/client/dashboard', signedUrl).toString());
      await expect(visitor).toHaveURL(/\/client\/login/);
    } finally {
      await guest.close();
    }
  });

  const failures = [
    {
      name: 'validation',
      status: 422,
      body: {
        message: 'Invalid portal target',
        errors: { contact_key: ['Portal access denied for this contact'] },
      },
      message: 'Portal access denied for this contact',
    },
    {
      name: 'validation without field errors',
      status: 422,
      body: { message: 'Portal target is unavailable' },
      message: 'Portal target is unavailable',
    },
    {
      name: 'forbidden',
      status: 403,
      body: {},
      message: 'You are not authorized to perform this action',
    },
    {
      name: 'missing target',
      status: 404,
      body: {},
      message: 'Record not found',
    },
    {
      name: 'server error',
      status: 500,
      body: {},
      message: 'Something went wrong',
    },
    {
      name: 'network error',
      status: 0,
      body: {},
      message:
        'Server not reachable. Check your internet connection and try again later.',
    },
    {
      name: 'empty URL',
      status: 200,
      body: '',
      message: 'Something went wrong',
    },
    {
      name: 'non-string URL',
      status: 200,
      body: { url: 'https://example.test' },
      message: 'Something went wrong',
    },
    {
      name: 'unsafe URL',
      status: 200,
      body: 'javascript:alert(1)',
      message: 'Something went wrong',
    },
  ];
  for (const failure of failures) {
    test(`${failure.name}: closes the blank popup and reports the error`, async ({
      page,
      portal,
    }) => {
      const client = await portal.party();
      await login(page);
      await page.goto(`/clients/${client.id}`);
      await page.route('**' + portalEndpoint, (route) =>
        failure.status === 0
          ? route.abort('failed')
          : route.fulfill({ status: failure.status, json: failure.body })
      );
      const popupPromise = page.waitForEvent('popup');
      await page
        .getByRole('button', { name: 'Client Portal', exact: true })
        .first()
        .click();
      const popup = await popupPromise;
      await expect.poll(() => popup.isClosed()).toBe(true);
      await expect(
        page.getByText(failure.message, { exact: true })
      ).toBeVisible();
      await expect(page.locator('[data-cy="navigationBar"]')).toBeVisible();
    });
  }

  test('popup blocked: retries with the signed URL and noopener', async ({
    page,
    portal,
  }) => {
    const client = await portal.party();
    await login(page);
    await page.goto(`/clients/${client.id}`);
    await page.evaluate(() => {
      const original = window.open.bind(window);
      window.open = (url, target, features) => {
        if (!url) return null;
        document.documentElement.dataset.portalFallback = JSON.stringify([
          url,
          target,
          features,
        ]);
        return original(url, target, features);
      };
    });
    const responsePromise = page.waitForResponse((response) =>
      response.url().endsWith(portalEndpoint)
    );
    const popupPromise = page.context().waitForEvent('page');
    await page
      .getByRole('button', { name: 'Client Portal', exact: true })
      .first()
      .click();
    const response = await responsePromise;
    expect(response.status()).toBe(200);
    const url = (await response.text()).trim();
    await expect(page.locator('html')).toHaveAttribute(
      'data-portal-fallback',
      JSON.stringify([url, '_blank', 'noopener'])
    );
    const popup = await popupPromise;
    try {
      await expect(popup).toHaveURL(/\/client\/dashboard/);
      expect(await popup.evaluate(() => window.opener === null)).toBe(true);
    } finally {
      await popup.close();
    }
  });
});

test.describe('Portal authorization settings', () => {
  test.setTimeout(60_000);

  test('translated labels, warning, integer days and zero survive saving and reload', async ({
    page,
    portal,
  }) => {
    await login(page);
    await page.goto('/settings/client_portal/authorization');
    const permanent = settingRow(page, 'Permanent Contact Links').getByRole(
      'switch'
    );
    const days = settingRow(page, 'Require Email Code After Days').getByRole(
      'textbox'
    );
    await expect(permanent).toHaveAttribute('aria-checked', 'false');
    await expect(
      page.getByText('enable_portal_key_login', { exact: true })
    ).toHaveCount(0);
    const warning = page.getByText(
      'Anyone with a permanent contact link can access the portal. Enable this only if you trust everyone who has these links.',
      { exact: true }
    );
    await expect(warning).toBeHidden();
    await permanent.click();
    await expect(warning).toBeVisible();
    await days.fill('7');
    await days.blur();
    await saveSettings(page, {
      enable_portal_key_login: true,
      portal_link_otp_after_days: 7,
    });
    await page.reload();
    await expect(permanent).toHaveAttribute('aria-checked', 'true');
    await expect(days).toHaveValue('7');
    await expect(warning).toBeVisible();
    await permanent.click();
    await days.fill('0');
    await days.blur();
    await saveSettings(page, {
      enable_portal_key_login: false,
      portal_link_otp_after_days: 0,
    });
    await page.reload();
    await expect(permanent).toHaveAttribute('aria-checked', 'false');
    await expect(days).toHaveAttribute('placeholder', '0');
    await expect(warning).toBeHidden();
  });

  test('negative days show the real API validation error and are not saved', async ({
    page,
    portal,
  }) => {
    await login(page);
    await page.goto('/settings/client_portal/authorization');
    const row = settingRow(page, 'Require Email Code After Days');
    await row.getByRole('textbox').fill('-1');
    await row.getByRole('textbox').blur();
    const responsePromise = page.waitForResponse(
      (response) =>
        response.url().includes('/api/v1/companies/') &&
        response.request().method() === 'PUT'
    );
    await page
      .getByRole('button', { name: 'Save', exact: true })
      .first()
      .click();
    const response = await responsePromise;
    expect(response.status()).toBe(422);
    const message = (await response.json()).errors[
      'settings.portal_link_otp_after_days'
    ][0];
    await expect(row.getByText(message, { exact: true })).toBeVisible();
    await page.reload();
    await expect(row.getByRole('textbox')).not.toHaveValue('-1');
  });
});

async function saveSettings(page: Page, expected: Record<string, unknown>) {
  const responsePromise = page.waitForResponse(
    (response) =>
      response.url().includes('/api/v1/companies/') &&
      response.request().method() === 'PUT'
  );
  await page.getByRole('button', { name: 'Save', exact: true }).first().click();
  const response = await responsePromise;
  expect(response.request().postDataJSON().settings).toMatchObject(expected);
  expect(response.status(), await response.text()).toBe(200);
  expect((await response.json()).data.settings).toMatchObject(expected);
  await expect(
    page.getByText('Successfully updated settings', { exact: true })
  ).toBeVisible();
}
