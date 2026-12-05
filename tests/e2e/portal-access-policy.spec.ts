import { login } from './helpers';
import {
  documentDestination,
  documentTypes,
  expect,
  openSignedPortal,
  portalEndpoint,
  settingRow,
  test,
} from './portal-links-helpers';
import { uniqueName } from './fixtures';

test.describe('Portal access policy integration', () => {
  test.setTimeout(120_000);

  for (const type of documentTypes.filter(
    (item) => item.entity !== 'purchase_order'
  )) {
    test(`${type.entity}: unsigned links require email verification when enabled; signed inspection stays silent`, async ({
      browser,
      page,
      portal,
    }) => {
      const client = await portal.party();
      const document = await portal.document(type, client);
      const invitation = document.invitations[0];
      // An invitation without a send date requires verification for any
      // positive age policy. Zero explicitly disables this gate.
      expect(invitation.sent_date).toBeFalsy();
      for (const days of [0, 1]) {
        await portal.settings({ portal_link_otp_after_days: days });
        // A normal first view marks a draft sent. Use a different document for
        // the disabled-policy case so the age-gated invitation stays undated.
        const candidate =
          days === 0 ? await portal.document(type, client) : document;
        const candidateInvitation = candidate.invitations[0];
        const guest = await browser.newContext();
        try {
          await guest.route('**/client/showBlob/**', (route) => route.abort());
          const visitor = await guest.newPage();
          const response = await visitor.goto(candidateInvitation.link);
          expect(response?.status()).toBe(200);
          if (days === 0) {
            await expect(visitor).toHaveURL(
              new RegExp(
                `/client/(${type.path}/${candidate.id}|${type.entity}/${candidateInvitation.key})`
              )
            );
          } else {
            await expect(visitor).toHaveURL(/\/portal\/invitation_otp\//);
            await expect(visitor.locator('[data-portal-otp]')).toBeVisible();
            await expect(visitor.locator('#resend-code')).toBeEnabled();
            expect(
              (await guest.cookies()).filter((cookie) =>
                cookie.name.startsWith('remember_contact_')
              )
            ).toHaveLength(0);
            await visitor.goto(
              new URL(
                `/client/${type.path}/${candidate.id}`,
                candidateInvitation.link
              ).toString()
            );
            await expect(visitor).toHaveURL(/\/client\/login/);
          }
        } finally {
          await guest.close();
        }
      }

      await login(page);
      await page.goto(`/${type.path}/${document.id}/edit`);
      await page
        .context()
        .route('**/client/showBlob/**', (route) => route.abort());
      const before = await portal.request.get(
        `/api/v1/${type.path}/${document.id}`
      );
      const viewedBefore = (await before.json()).data.invitations[0]
        .viewed_date;
      await openSignedPortal(
        page,
        () =>
          page
            .getByRole('button', { name: 'View in Portal', exact: true })
            .first()
            .click(),
        {
          entity: type.entity,
          key: invitation.key,
        },
        documentDestination(type, document, invitation.key)
      );
      const after = await portal.request.get(
        `/api/v1/${type.path}/${document.id}`
      );
      expect((await after.json()).data.invitations[0].viewed_date).toBe(
        viewedBefore
      );
    });
  }

  test('permanent contact links cannot bypass a required portal password', async ({
    browser,
    page,
    portal,
  }) => {
    const client = await portal.party();
    const response = await portal.request.put(`/api/v1/clients/${client.id}`, {
      data: {
        ...client,
        settings: {
          enable_client_portal: true,
          enable_client_portal_password: true,
        },
        contacts: client.contacts.map((contact) => ({
          ...contact,
          password: 'Portal-e2e-password-123!',
        })),
      },
    });
    expect(response.status(), await response.text()).toBe(200);
    await portal.settings({
      enable_portal_key_login: true,
      enable_client_portal_password: true,
    });
    const guest = await browser.newContext();
    try {
      const visitor = await guest.newPage();
      await visitor.goto(client.contacts[0].link);
      await expect(visitor).toHaveURL(/\/client\/login/);
      await expect(visitor.locator('#loginBtn')).toBeVisible();
    } finally {
      await guest.close();
    }
    await login(page);
    await page.goto(`/clients/${client.id}`);
    await openSignedPortal(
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
  });

  test('vendor permanent contact links obey the same company toggle', async ({
    browser,
    portal,
  }) => {
    const vendor = await portal.party(true);
    for (const enabled of [false, true]) {
      await portal.settings({ enable_portal_key_login: enabled });
      const guest = await browser.newContext();
      try {
        const visitor = await guest.newPage();
        const response = await visitor.goto(vendor.contacts[0].link);
        expect(response?.status()).toBe(200);
        await expect(visitor).toHaveURL(
          enabled
            ? /\/vendor\/(dashboard|purchase_orders)/
            : /\/vendors(?:\?|$)/
        );
      } finally {
        await guest.close();
      }
    }
  });

  test('real API rejects unknown portal contacts and invitation keys', async ({
    portal,
  }) => {
    for (const target of [
      { contact_key: 'unknown-portal-contact' },
      { entity: 'invoice', key: 'unknown-portal-invitation' },
    ]) {
      const response = await portal.request.post(portalEndpoint, {
        data: { context: 'portal', ...target },
      });
      expect([403, 404, 422]).toContain(response.status());
    }
  });

  for (const scope of ['client', 'group'] as const) {
    test(`security settings remain company-only in ${scope} settings`, async ({
      api,
      page,
      portal,
    }) => {
      await login(page);
      if (scope === 'client') {
        const client = await portal.party();
        await page.goto('/clients');
        const row = page.locator('tbody tr').filter({ hasText: client.name });
        await row.getByRole('button', { name: 'Actions', exact: true }).click();
        await page
          .locator('[data-tippy-root]:visible')
          .getByText('Settings', { exact: true })
          .click();
      } else {
        const group = await api.createEntity('group_settings', {
          name: uniqueName('portal-settings-group'),
          settings: {},
        });
        await page.goto(`/settings/group_settings/${group.id}/edit`);
        await page
          .getByRole('button', { name: 'Configure Settings', exact: true })
          .click();
      }
      await page.waitForURL('**/settings/company_details');
      // Stay in the SPA so the chosen client/group scope is preserved.
      await page
        .getByRole('link', { name: 'Client Portal', exact: true })
        .first()
        .click();
      await page
        .getByRole('link', { name: 'Authorization', exact: true })
        .click();
      await expect(
        page.getByText(
          scope === 'client' ? /^Client Settings:/ : /^Group Settings:/
        )
      ).toBeVisible();
      await expect(settingRow(page, 'Permanent Contact Links')).toHaveCount(0);
      await expect(
        settingRow(page, 'Require Email Code After Days')
      ).toHaveCount(0);
      await expect(
        settingRow(page, 'Password Protect Invoices').getByRole('switch')
      ).toBeVisible();
    });
  }
});
