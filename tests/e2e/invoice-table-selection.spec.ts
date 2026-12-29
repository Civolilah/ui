import dayjs from 'dayjs';
import { test, expect, uniqueName } from './fixtures';
import { login } from './helpers';
import { resetUserReactSettings, updateUserReactSettings } from './api-helpers';
import {
  applyColumnFilter,
  dataTableColumnHeader,
} from './entity-user-filter-helpers';
import { setStatusFilter } from './status-filter-helpers';

test.afterEach(async ({ api }) => {
  await resetUserReactSettings(api.context);
});

for (const filter of ['status', 'date range', 'assigned user'] as const) {
  test(`changing invoice ${filter} clears the hidden invoice from bulk actions`, async ({
    page,
    api,
  }) => {
    expect(api.context.userId).toBeTruthy();
    await updateUserReactSettings(api.context, {
      react_table_columns: {
        invoice: ['number', 'date', 'assigned_user', 'status'],
      },
    });
    const prefix = uniqueName('sel');
    const client = await api.createEntity('clients', {
      name: prefix,
      contacts: [{ email: prefix + '@example.test' }],
    });
    const month = dayjs().startOf('month');
    const numbers = [prefix + '-old', prefix + '-new'];
    for (const [index, number] of numbers.entries()) {
      const invoice = await api.createEntity('invoices', {
        client_id: client.id,
        number,
        status_id: '1',
        date: month
          .subtract(1 - index, 'month')
          .add(1, 'day')
          .format('YYYY-MM-DD'),
        assigned_user_id: index === 0 ? '' : api.context.userId,
        line_items: [
          { product_key: 'Selection', cost: 10, quantity: 1, type_id: '1' },
        ],
      });
      expect(invoice?.number).toBe(number);
      if (filter === 'status' && index === 0) {
        // Invoices are created as drafts. Use the transition the UI uses.
        const response = await page.request.post(
          new URL('/api/v1/invoices/bulk', api.context.baseUrl).href,
          {
            headers: api.context.headers,
            data: { action: 'mark_sent', ids: [invoice.id] },
          }
        );
        expect(response.ok()).toBe(true);
      }
    }
    await login(page);
    await page
      .locator('[data-cy="navigationBar"]')
      .getByRole('link', { name: 'Invoices', exact: true })
      .click();
    const table = page.locator('[data-cy="dataTable"]');
    const rows = table
      .locator('tbody tr')
      .filter({ has: page.getByRole('checkbox') });
    const bulk = table.locator('[data-cy="bulkActionsTrigger"]');
    const filtered = page.waitForResponse((response) => {
      const url = new URL(response.url());
      return (
        url.pathname === '/api/v1/invoices' &&
        url.searchParams.get('filter') === prefix &&
        response.ok()
      );
    });
    await table.locator('#filter').fill(prefix);
    await filtered;
    await expect(rows).toHaveCount(2);
    await rows.filter({ hasText: numbers[0] }).getByRole('checkbox').click();
    await expect(bulk).toBeEnabled();

    if (filter === 'status') {
      await setStatusFilter(page, 'Draft');
    } else if (filter === 'assigned user') {
      const assigned = rows
        .filter({ hasText: numbers[1] })
        .getByRole('cell')
        .nth(3);
      await expect(assigned).not.toBeEmpty();
      await applyColumnFilter(page, 'Assigned User', [
        (await assigned.innerText()).trim(),
      ]);
    } else {
      await dataTableColumnHeader(page, 'Date')
        .getByText('Date', { exact: true })
        .locator('xpath=preceding-sibling::div[1]')
        .click();
      await page.locator('.ant-picker-range:visible input').first().click();
      for (const day of [1, 3]) {
        const date = month.date(day).format('YYYY-MM-DD');
        await page
          .locator(`.ant-picker-cell-in-view[title="${date}"]:visible`)
          .click();
      }
    }
    await expect(rows).toHaveCount(1);
    await expect(rows).toContainText(numbers[1]);
    await expect(rows.getByRole('checkbox')).not.toBeChecked();
    await expect(bulk).toBeHidden();
  });
}
