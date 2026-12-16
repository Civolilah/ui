import { login } from './helpers';
import { expect, openSignedPortal, test } from './portal-links-helpers';

test('a portal URL expires after its real five-minute signing lifetime', async ({
  browser,
  page,
  portal,
}) => {
    test.setTimeout(380_000);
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
  const expires = Number(new URL(signedUrl).searchParams.get('expires'));

  // Wait for the server-issued deadline. Browser clock emulation cannot
  // establish that Laravel rejects a correctly signed but expired URL.
  await expect
    .poll(() => Math.floor(Date.now() / 1000), {
      timeout: 310_000,
      intervals: [1000],
    })
    .toBeGreaterThan(expires);
  const guest = await browser.newContext({ ignoreHTTPSErrors: true });
  try {
    const visitor = await guest.newPage();
    expect((await visitor.goto(signedUrl))?.status()).toBe(403);
    await visitor.goto(new URL('/client/dashboard', signedUrl).toString());
    await expect(visitor).toHaveURL(/\/client\/login/);
    expect(
      (await guest.cookies()).filter((cookie) =>
        cookie.name.startsWith('remember_contact_')
      )
    ).toHaveLength(0);
  } finally {
    await guest.close();
  }
});
