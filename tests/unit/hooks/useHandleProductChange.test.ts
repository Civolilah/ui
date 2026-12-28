import { describe, expect, test, vi } from 'vitest';
import type { InvoiceItem } from '$app/common/interfaces/invoice-item';
import type { Product } from '$app/common/interfaces/product';
import type { ProductTableResource } from '$app/pages/invoices/common/components/ProductsTable';
import { useHandleProductChange } from '$app/pages/invoices/common/hooks/useHandleProductChange';

const mocks = vi.hoisted(() => ({
  company: {
    fill_products: true,
    enable_product_quantity: false,
    default_quantity: true,
    convert_products: false,
    settings: { currency_id: '1' },
  },
}));

vi.mock('$app/common/hooks/useCurrentCompany', () => ({
  useCurrentCompany: () => mocks.company,
}));
vi.mock('$app/common/hooks/useResolveCurrency', () => ({
  useResolveCurrency: () => () => undefined,
}));
vi.mock('$app/common/hooks/clients/useClientResolver', () => ({
  useClientResolver: () => ({ find: vi.fn() }),
}));

const product = {
  product_key: 'pro_plan',
  price: 12,
  cost: 0,
  quantity: 3,
  notes: 'The Pro Plan',
  tax_name1: 'VAT',
  tax_rate1: 20,
  custom_value1: 'Product custom',
  custom_value4: '',
  tax_id: '3',
} as Product;

const lineItem = (overrides: Partial<InvoiceItem> = {}) =>
  ({
    _id: 'line-1',
    product_key: '',
    quantity: 5,
    cost: 100,
    notes: 'Tracked task',
    tax_name1: '',
    tax_rate1: 0,
    custom_value1: '',
    custom_value4: '',
    tax_id: '1',
    ...overrides,
  }) as InvoiceItem;

const handleChange = (type: 'product' | 'task', item: InvoiceItem) => {
  const onChange = vi.fn();
  const resource = { line_items: [item] } as unknown as ProductTableResource;

  return {
    onChange,
    handler: useHandleProductChange({
      relationType: 'client_id',
      resource,
      type,
      onChange,
    }),
  };
};

describe('useHandleProductChange', () => {
  test.each([
    ['task', '', ''],
    ['task', 'Consulting', 'Consulting'],
    ['product', 'Previous', 'Stock'],
  ] as const)('selecting a tagged product on a %s row with tags "%s" yields "%s"', async (type, tags, expected) => {
    const { onChange, handler } = handleChange(type, lineItem({ tags }));
    const tagged = { ...product, tags: [{ name: 'Stock' }] } as Product;

    await handler(0, tagged.product_key, tagged);

    expect(onChange).toHaveBeenCalledWith(
      0,
      expect.objectContaining({ tags: expected })
    );
  });

  test('keeps logged hours, rate, taxes and custom values on a task line', async () => {
    const { onChange, handler } = handleChange(
      'task',
      lineItem({
        tax_name1: 'GST',
        tax_rate1: 10,
        custom_value1: 'Task custom',
        tax_id: '2',
      })
    );

    await handler(0, 'pro_plan', product);

    expect(onChange).toHaveBeenCalledWith(
      0,
      expect.objectContaining({
        product_key: 'pro_plan',
        quantity: 5,
        cost: 100,
        notes: 'Tracked task',
        tax_name1: 'GST',
        tax_rate1: 10,
        custom_value1: 'Task custom',
        tax_id: '2',
      })
    );
  });

  test('fills an empty line item from the service', async () => {
    const { onChange, handler } = handleChange(
      'product',
      lineItem({
        quantity: 0,
        cost: 0,
        notes: '',
      })
    );

    await handler(0, 'pro_plan', product);

    expect(onChange).toHaveBeenCalledWith(
      0,
      expect.objectContaining({
        product_key: 'pro_plan',
        quantity: 1,
        cost: 12,
        notes: 'The Pro Plan',
        tax_name1: 'VAT',
        tax_rate1: 20,
        custom_value1: 'Product custom',
        tax_id: '3',
      })
    );
  });

  test('replaces the previous product values when switching products on a product line', async () => {
    const { onChange, handler } = handleChange(
      'product',
      lineItem({
        product_key: 'basic_plan',
        quantity: 1,
        cost: 100,
        notes: 'The Basic Plan',
        tax_name1: 'GST',
        tax_rate1: 10,
        custom_value1: 'Basic custom',
        tax_id: '2',
        product_cost: 40,
      })
    );

    await handler(0, 'pro_plan', product);

    expect(onChange).toHaveBeenCalledWith(
      0,
      expect.objectContaining({
        product_key: 'pro_plan',
        quantity: 1,
        cost: 12,
        notes: 'The Pro Plan',
        tax_name1: 'VAT',
        tax_rate1: 20,
        custom_value1: 'Product custom',
        tax_id: '3',
        product_cost: 0,
      })
    );
  });

  test('uses the product quantity on a new product line', async () => {
    mocks.company.enable_product_quantity = true;
    mocks.company.default_quantity = false;

    try {
      const { onChange, handler } = handleChange(
        'product',
        lineItem({ quantity: 1, cost: 0, notes: '' })
      );

      await handler(0, 'pro_plan', product);

      expect(onChange).toHaveBeenCalledWith(
        0,
        expect.objectContaining({ quantity: 3, cost: 12 })
      );
    } finally {
      mocks.company.enable_product_quantity = false;
      mocks.company.default_quantity = true;
    }
  });
});
