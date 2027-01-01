import { expect, type Locator, type Page, test } from '@playwright/test';

const clientKey = '/api/v1/invoices.client_id';
const amountKey = '/api/v1/invoices.amount';
type Widths = Record<string, number>;

declare global {
  interface Window {
    columnWidthWrites: number;
  }
}

test.beforeEach(async ({ page }) => {
  // A final localStorage snapshot alone cannot detect writes on every mousemove.
  await page.addInitScript(() => {
    window.columnWidthWrites = 0;
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (this === localStorage && key === 'columnWidths') {
        window.columnWidthWrites++;
      }
      setItem.call(this, key, value);
    };
  });
  await page.goto('/tests/e2e/fixtures/table-columns/index.html');
  await expect(page.getByRole('table')).toBeVisible();
});

function storage(page: Page) {
  return page.evaluate(() => ({
    writes: window.columnWidthWrites,
    widths: JSON.parse(localStorage.getItem('columnWidths') ?? '{}') as Widths,
  }));
}

async function loadWidths(page: Page, widths: Widths) {
  await page.evaluate((values) => {
    localStorage.setItem('columnWidths', JSON.stringify(values));
  }, widths);
  await page.reload();
}

function width(cell: Locator) {
  return cell.evaluate((element) =>
    Math.round(element.getBoundingClientRect().width)
  );
}

async function startDrag(page: Page, header: Locator) {
  const point = await header.locator('.column-resizer').evaluate((handle) => {
    const rect = handle.getBoundingClientRect();
    return { x: Math.round(rect.left + rect.width / 2), y: rect.top + 8 };
  });
  await page.mouse.move(point.x, point.y);
  await page.mouse.down();
  await expect(page.getByRole('table')).toHaveClass(/is-resizing/);
  return point;
}

test('drag updates the whole column live, saves once on release and survives reload', async ({
  page,
}) => {
  const header = page.getByRole('columnheader', { name: 'Client' });
  const body = page.getByRole('cell', { name: /long client name/ });
  const footer = page.getByRole('cell', { name: 'Client total' });
  const original = await width(header);
  const { x, y } = await startDrag(page, header);
  await expect(page.getByRole('table')).toHaveCSS('user-select', 'none');
  await expect(page.locator('body')).toHaveCSS('cursor', 'col-resize');

  // Drag outside the header and far enough left to hide the sort icons.
  const icon = header.locator('svg').first();
  await expect(icon).toBeVisible();
  await page.mouse.move(x - original + 80, y + 100, { steps: 8 });
  await expect(icon).toBeHidden();
  const preview = await width(header);
  expect(preview).toBeLessThan(original);
  expect(await width(body)).toBe(preview);
  expect(await width(footer)).toBe(preview);
  expect(
    await body.evaluate((cell) => cell.scrollWidth > cell.clientWidth)
  ).toBe(true);
  expect(await storage(page)).toEqual({ writes: 0, widths: {} });

  await page.mouse.up();
  await expect(page.getByRole('table')).not.toHaveClass(/is-resizing/);
  const saved = await storage(page);
  expect(saved.writes).toBe(1);
  expect(saved.widths[clientKey]).toBeGreaterThan(0);
  expect(await width(header)).toBe(preview);
  await expect(page.locator('output')).toBeEmpty();

  await page.reload();
  await expect.poll(() => width(header)).toBe(preview);
  await expect(icon).toBeHidden();
  const next = await startDrag(page, header);
  await page.mouse.move(next.x + 110, next.y);
  await expect(icon).toBeVisible();
  await page.mouse.up();
  await expect.poll(() => width(header)).toBeGreaterThan(preview);
  expect((await storage(page)).widths[clientKey]).toBeGreaterThan(
    saved.widths[clientKey]
  );
});

test('double-click restores natural sizing including the body and footer, preserving other widths', async ({
  page,
}) => {
  const header = page.getByRole('columnheader', { name: 'Client' });
  const icon = header.locator('svg').first();
  const body = page.getByRole('cell', { name: /long client name/ });
  const footer = page.getByRole('cell', { name: 'Client total' });
  const others = { [amountKey]: 140, '/api/v1/quotes.client_id': 200 };
  await loadWidths(page, others);
  await expect(page.getByRole('cell', { name: '$120.00' })).not.toHaveCSS(
    'max-width',
    'none'
  );
  const natural = await width(header);

  await loadWidths(page, { ...others, [clientKey]: 49 });
  await expect(icon).toBeHidden();
  await expect(footer).not.toHaveCSS('max-width', 'none');
  expect(await width(header)).toBeLessThan(natural);
  await header.locator('.column-resizer').dblclick();
  await expect(icon).toBeVisible();
  await expect(body).toHaveCSS('max-width', 'none');
  await expect(footer).toHaveCSS('max-width', 'none');
  expect(await width(header)).toBe(natural);
  expect(await storage(page)).toEqual({
    writes: 1,
    widths: { ...others, [clientKey]: -1 },
  });
  await page.reload();
  await expect.poll(() => width(header)).toBe(natural);
});

test('removing a resized column frees the reused cells and adding it back restores its width', async ({
  page,
}) => {
  await loadWidths(page, { [clientKey]: 50 });
  const client = page.getByRole('columnheader', { name: 'Client' });
  const toggle = page.getByRole('button', { name: 'Toggle client' });
  await expect(
    page.getByRole('cell', { name: /long client name/ })
  ).not.toHaveCSS('max-width', 'none');
  await expect(client.locator('svg').first()).toBeVisible();
  const resized = await width(client);
  await toggle.click();
  await expect(client).toHaveCount(0);
  await expect(page.getByRole('cell', { name: '$120.00' })).toHaveCSS(
    'max-width',
    'none'
  );
  await expect(page.getByRole('cell', { name: 'Amount total' })).toHaveCSS(
    'max-width',
    'none'
  );
  expect(
    await width(page.getByRole('columnheader', { name: 'Amount' }))
  ).toBeGreaterThan(resized);
  await toggle.click();
  await expect.poll(() => width(client)).toBe(resized);
  expect(await storage(page)).toEqual({
    writes: 0,
    widths: { [clientKey]: 50 },
  });
});

for (const end of ['mouseup', 'blur']) {
  test(`${end} before the next frame commits the last valid move and ends the drag`, async ({
    page,
  }) => {
    const header = page.getByRole('columnheader', { name: 'Client' });
    const original = await width(header);
    const { x } = await startDrag(page, header);
    // Dispatch in one task so no animation frame can run before release.
    await page.evaluate(
      ({ x, end }) => {
        for (const clientX of [x - 100, x + 150, 0]) {
          document.dispatchEvent(new MouseEvent('mousemove', { clientX }));
        }
        if (end === 'blur') {
          window.dispatchEvent(new Event('blur'));
        } else {
          document.dispatchEvent(new MouseEvent('mouseup'));
        }
      },
      { x, end }
    );
    const table = page.getByRole('table');
    await expect(table).not.toHaveClass(/is-resizing/);
    await expect(table).not.toHaveCSS('user-select', 'none');
    await expect(page.locator('body')).not.toHaveCSS('cursor', 'col-resize');
    const committed = await width(header);
    expect(committed).toBeGreaterThan(original);
    await page.mouse.move(x - 60, 100);
    await page.mouse.up();
    expect(await width(header)).toBe(committed);
    expect((await storage(page)).writes).toBe(1);
    await page.reload();
    await expect.poll(() => width(header)).toBe(committed);
  });
}

test('ordinary clicks, other mouse buttons and drags away from the handle leave widths alone', async ({
  page,
}) => {
  await loadWidths(page, { [clientKey]: 160 });
  const header = page.getByRole('columnheader', { name: 'Client' });
  const handle = header.locator('.column-resizer');
  await handle.click();
  await handle.hover();
  await page.mouse.down({ button: 'right' });
  await page.mouse.move(680, 100);
  await page.mouse.up({ button: 'right' });
  await header.getByText('Client').dblclick();
  await expect(page.locator('output')).toHaveText('client_id|desc');
  await header.hover({ position: { x: 5, y: 5 } });
  await page.mouse.down();
  await page.mouse.move(680, 100);
  await page.mouse.up();
  await expect(
    page
      .getByRole('columnheader', { name: 'Actions' })
      .locator('.column-resizer')
  ).toHaveCount(0);
  expect(await storage(page)).toEqual({
    writes: 0,
    widths: { [clientKey]: 160 },
  });
});
