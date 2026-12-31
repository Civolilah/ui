import type { Locator, Page } from '@playwright/test';
import { emailForCurrentAccount } from '$tests/e2e/accounts';
import { getCompany, updateCompany } from '$tests/e2e/api-helpers';
import {
  type ApiFixture,
  expect,
  resetAccountBeforeAll,
  test,
  uniqueName,
} from '$tests/e2e/fixtures';
import {
  fillDebounced,
  login,
  waitForDebouncedCommit,
} from '$tests/e2e/helpers';

test.describe.configure({ timeout: 90000 });

resetAccountBeforeAll();

type Fields = Record<string, unknown>;

const PLACEHOLDER = '**********';
const ALWAYS_ASK_FOR_PASSWORD = { default_password_timeout: 1 };

const companySettings = {
  email_sending_method: 'client_postmark',
  postmark_secret: 'company-key',
};

const providers = [
  {
    name: 'Postmark',
    settings: { email_sending_method: 'client_postmark' },
    keys: [{ label: 'Secret', property: 'postmark_secret' }],
  },
  {
    name: 'Mailgun',
    settings: { email_sending_method: 'client_mailgun' },
    keys: [{ label: 'Secret', property: 'mailgun_secret' }],
  },
  {
    name: 'Brevo',
    settings: { email_sending_method: 'client_brevo' },
    keys: [{ label: 'Secret', property: 'brevo_secret' }],
  },
  {
    name: 'Amazon SES',
    settings: {
      email_sending_method: 'client_ses',
      ses_region: 'us-east-1',
      ses_from_address: 'ses@example.com',
    },
    keys: [
      { label: 'SES Secret Key', property: 'ses_secret_key' },
      { label: 'SES Access Key ID', property: 'ses_access_key' },
    ],
  },
];

const levels = [
  { level: 'group', type: 'group_settings', open: openGroupEmailSettings },
  { level: 'client', type: 'clients', open: openClientEmailSettings },
] as const;

test.beforeEach(async ({ settingsGuard }) => {
  await settingsGuard.snapshot();
});

for (const { name, settings, keys } of providers) {
  test(`company ${name} keys stay hidden until they are revealed`, async ({
    page,
    api,
  }) => {
    const secrets = keys.map(({ property }) => [property, `${property}-key`]);

    await updateCompanySettings(api, {
      ...settings,
      ...Object.fromEntries(secrets),
    });

    await login(page);
    await openEmailSettings(page);

    for (const { label, property } of keys) {
      const key = settingInput(page, label);

      await expectPlaceholder(key);
      await eyeIcon(key).click();
      await expectRevealed(key, `${property}-key`);
    }

    for (const { label } of keys) {
      const key = settingInput(page, label);

      await eyeIcon(key).click();
      await expectPlaceholder(key);
    }
  });
}

test('company key is revealed only with the correct password', async ({
  page,
  api,
}) => {
  await updateCompanySettings(api, companySettings, ALWAYS_ASK_FOR_PASSWORD);

  await login(page);
  await openEmailSettings(page);

  const key = settingInput(page, 'Secret');
  const password = page.locator('#current_password');
  const continueButton = page.getByRole('button', {
    name: 'Continue',
    exact: true,
  });

  await eyeIcon(key).click();
  await expect(password).toBeVisible();
  await expectPlaceholder(key);

  await password.fill('wrong-password');
  await continueButton.click();
  await expect(
    page.getByText('The current password is incorrect.', { exact: true })
  ).toBeVisible();
  await expect(password).toBeVisible();
  await expectPlaceholder(key);

  await password.fill('password');
  await continueButton.click();
  await expectRevealed(key, 'company-key');

  await eyeIcon(key).click();
  await expectPlaceholder(key);
  await eyeIcon(key).click();
  await expect(password).toBeVisible();
  await expectPlaceholder(key);
});

test('saving other company settings keeps the stored key', async ({
  page,
  api,
}) => {
  await updateCompanySettings(api, companySettings);

  await login(page);
  await openEmailSettings(page);

  const fromName = uniqueName('sender');
  await fillDebounced(settingInput(page, 'From Name'), fromName);
  await saveSettings(page);
  await expectPlaceholder(settingInput(page, 'Secret'));
  expect(await getStoredCompanySettings(page, api)).toMatchObject({
    postmark_secret: 'company-key',
    email_from_name: fromName,
  });

  const idNumber = uniqueName('id');
  await page.goto('/settings/company_details');
  await fillDebounced(settingInput(page, 'ID Number'), idNumber);
  await saveSettings(page);
  expect(await getStoredCompanySettings(page, api)).toMatchObject({
    postmark_secret: 'company-key',
    id_number: idNumber,
  });
});

test('company key can be replaced and removed', async ({ page, api }) => {
  await updateCompanySettings(api, companySettings);

  await login(page);
  await openEmailSettings(page);

  const key = settingInput(page, 'Secret');

  await fillDebounced(key, 'replaced-key');
  await eyeIcon(key).click();
  await expectRevealed(key, 'replaced-key');
  await saveSettings(page);
  await expectPlaceholder(key);
  expect(await getStoredCompanySettings(page, api)).toMatchObject({
    postmark_secret: 'replaced-key',
  });

  await key.click();
  await key.pressSequentially('typed-key');
  await waitForDebouncedCommit(page);
  await saveSettings(page);
  await expectPlaceholder(key);
  expect(await getStoredCompanySettings(page, api)).toMatchObject({
    postmark_secret: 'typed-key',
  });

  await fillDebounced(key, '');
  await saveSettings(page);
  await expect(key).toHaveValue('');
  expect(await getStoredCompanySettings(page, api)).toMatchObject({
    postmark_secret: '',
  });
});

test('test email can be sent while the company key is hidden', async ({
  page,
  api,
}) => {
  await updateCompanySettings(api, companySettings);
  await page.route('**/api/v1/mailer/check', (route) =>
    route.fulfill({ json: { message: 'Success' } })
  );

  await login(page);
  await openEmailSettings(page);
  await expectPlaceholder(settingInput(page, 'Secret'));

  const sendButton = page.getByRole('button', {
    name: 'Send Test Email',
    exact: true,
  });
  await expect(sendButton).toBeEnabled();

  const submitted = page.waitForRequest('**/api/v1/mailer/check');
  await sendButton.click();
  expect((await submitted).postDataJSON()).toMatchObject({
    mailer: 'client_postmark',
    postmark_secret: PLACEHOLDER,
  });
});

for (const { level, type, open } of levels) {
  test(`${level} key is revealed without a password and survives other changes`, async ({
    page,
    api,
  }) => {
    await updateCompanySettings(api, companySettings, ALWAYS_ASK_FOR_PASSWORD);
    const record = await api.createEntity(type, {
      name: uniqueName(`email-keys-${level}`),
      settings: {
        email_sending_method: 'client_postmark',
        postmark_secret: `${level}-key`,
        email_from_name: 'Original Sender',
      },
    });

    await login(page);
    await open(page, record);

    const key = settingInput(page, 'Secret');

    await expectHidden(key);
    await eyeIcon(key).click();
    await expectRevealed(key, `${level}-key`);
    await eyeIcon(key).click();
    await expectHidden(key);

    await fillDebounced(settingInput(page, 'From Name'), 'Changed Sender');
    await saveSettings(page);
    expect(await getStoredSettings(page, api, type, record)).toMatchObject({
      postmark_secret: `${level}-key`,
      email_from_name: 'Changed Sender',
    });

    await expectHidden(key);
    await eyeIcon(key).click();
    await expectRevealed(key, `${level}-key`);
  });

  test(`${level} key can be replaced and removed`, async ({ page, api }) => {
    await updateCompanySettings(api, companySettings);
    const record = await api.createEntity(type, {
      name: uniqueName(`email-keys-${level}`),
      settings: {
        email_sending_method: 'client_postmark',
        postmark_secret: `${level}-key`,
      },
    });

    await login(page);
    await open(page, record);

    const key = settingInput(page, 'Secret');

    await fillDebounced(key, 'replaced-key');
    await saveSettings(page);
    expect(await getStoredSettings(page, api, type, record)).toMatchObject({
      postmark_secret: 'replaced-key',
    });
    await expectHidden(key);
    await eyeIcon(key).click();
    await expectRevealed(key, 'replaced-key');

    await settingRow(page, 'Secret').getByRole('checkbox').uncheck();
    await expect(key).toBeDisabled();
    await saveSettings(page);
    expect(await getStoredSettings(page, api, type, record)).not.toHaveProperty(
      'postmark_secret'
    );
    expect(await getStoredCompanySettings(page, api)).toMatchObject({
      postmark_secret: 'company-key',
    });
  });
}

test('ordinary password fields still show and hide the typed text', async ({
  page,
}) => {
  await page.goto('/login');
  await page
    .locator('input[name="email"]')
    .fill(emailForCurrentAccount('user@example.com'));
  await page.getByRole('button', { name: 'Continue', exact: true }).click();

  const password = page.locator('input[name="password"]');

  await password.fill('password');
  await expectHidden(password);
  await eyeIcon(password).click();
  await expectRevealed(password, 'password');
  await eyeIcon(password).click();
  await expectHidden(password);
  await expect(password).toHaveValue('password');
});

function settingRow(page: Page, label: string) {
  return page
    .locator('dt')
    .filter({ has: page.getByText(label, { exact: true }) })
    .locator('..');
}

function settingInput(page: Page, label: string) {
  return settingRow(page, label).locator('dd input');
}

function eyeIcon(input: Locator) {
  return input.locator('..').locator('svg');
}

async function expectHidden(input: Locator) {
  await expect(input).toHaveAttribute('type', 'password');
}

async function expectPlaceholder(input: Locator) {
  await expect(input).toHaveValue(PLACEHOLDER);
  await expectHidden(input);
}

async function expectRevealed(input: Locator, value: string) {
  await expect(input).toHaveValue(value);
  await expect(input).toHaveAttribute('type', 'text');
}

async function openEmailSettings(page: Page) {
  await page.goto('/settings/email_settings');
  await settingRow(page, 'Email Provider').waitFor();
}

async function openGroupEmailSettings(page: Page, group: Fields) {
  await page.goto(`/settings/group_settings/${group.id}/edit`);
  await page
    .getByRole('button', { name: 'Configure Settings', exact: true })
    .click();
  await openEmailSettingsFromSidebar(page);
}

async function openClientEmailSettings(page: Page, client: Fields) {
  await page.goto('/clients');
  await page
    .locator('tbody tr')
    .filter({ hasText: String(client.name) })
    .getByRole('button', { name: 'Actions', exact: true })
    .click();
  await page
    .locator('[data-tippy-root]:visible')
    .getByText('Settings', { exact: true })
    .click();
  await openEmailSettingsFromSidebar(page);
}

async function openEmailSettingsFromSidebar(page: Page) {
  await page.waitForURL('**/settings/company_details');
  await page
    .getByRole('link', { name: 'Email Settings', exact: true })
    .first()
    .click();
  await settingRow(page, 'Email Provider').waitFor();
}

async function saveSettings(page: Page) {
  const updated = page.waitForResponse(
    (response) =>
      /\/api\/v1\/(companies|group_settings|clients)\//.test(response.url()) &&
      response.request().method() === 'PUT'
  );

  await page.getByRole('button', { name: 'Save', exact: true }).first().click();
  expect((await updated).ok()).toBeTruthy();
}

async function updateCompanySettings(
  api: ApiFixture,
  settings: Fields,
  fields: Fields = {}
) {
  const { companyId, company } = await getCompany(api.context);

  await updateCompany(api.context, companyId, {
    ...company,
    ...fields,
    settings: { ...company.settings, ...settings },
  });
}

async function getStoredCompanySettings(page: Page, api: ApiFixture) {
  const { companyId } = await getCompany(api.context);
  const response = await page.request.post(
    `${api.context.baseUrl}/api/v1/companies/${companyId}/reveal_settings`,
    { headers: { ...api.context.headers, 'X-Api-Password': 'password' } }
  );

  expect(response.ok()).toBeTruthy();

  return (await response.json()).data.settings as Fields;
}

async function getStoredSettings(
  page: Page,
  api: ApiFixture,
  type: 'group_settings' | 'clients',
  record: Fields
) {
  const response = await page.request.get(
    `${api.context.baseUrl}/api/v1/${type}/${record.id}`,
    { headers: api.context.headers }
  );

  expect(response.ok()).toBeTruthy();

  return (await response.json()).data.settings as Fields;
}
