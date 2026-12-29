import { expect, test, uniqueName } from './fixtures';
import { login } from './helpers';
import { createClientViaApi } from './invoice-enter-payment-helpers';

for (const resource of ['invoices', 'credits'] as const) {
  test(`filtering payment ${resource} preserves checked rows and edited amounts`, async ({
    page,
    api,
  }) => {
    const clientId = await createClientViaApi(api, uniqueName('allocation'));
    const numbers = [uniqueName('first'), uniqueName('second')];
    const ids = [];
    for (const number of numbers) {
      const record = await api.createEntity(resource, {
        client_id: clientId,
        number,
        line_items: [
          { product_key: 'Allocation', cost: 100, quantity: 1, type_id: '1' },
        ],
      });
      expect(record?.id).toBeTruthy();
      ids.push(record.id);
    }
    const response = await page.request.post(
      new URL(`/api/v1/${resource}/bulk`, api.context.baseUrl).href,
      { headers: api.context.headers, data: { action: 'mark_sent', ids } }
    );
    expect(response.ok()).toBe(true);

    await login(page);
    await page.goto('/payments/create?client=' + clientId);
    const table = page
      .locator('[data-cy="dataTable"]')
      .filter({ hasText: numbers[0] });
    await expect(table).toBeVisible({ timeout: 20000 });
    const rows = table.locator('tbody tr');
    const first = rows.filter({ hasText: numbers[0] });
    const second = rows.filter({ hasText: numbers[1] });
    const amount = first.locator('input:not([type="checkbox"])');
    const filter = table.locator('#filter');

    await first.getByRole('checkbox').click();
    await amount.fill('37');
    await amount.blur();
    await expect(amount).toHaveValue(/^37([.,]0+)?$/);
    await filter.fill(numbers[1]);

    const filtered = page
      .locator('[data-cy="dataTable"]')
      .filter({ hasText: numbers[1] });
    await expect(filtered.locator('tbody tr')).toHaveCount(1);
    await expect(
      filtered.locator('thead input[type="checkbox"]')
    ).not.toBeChecked();
    await filtered.locator('tbody').getByRole('checkbox').click();
    await filtered.locator('#filter').clear();

    await expect(first.getByRole('checkbox')).toBeChecked();
    await expect(second.getByRole('checkbox')).toBeChecked();
    await expect(amount).toHaveValue(/^37([.,]0+)?$/);
  });
}
