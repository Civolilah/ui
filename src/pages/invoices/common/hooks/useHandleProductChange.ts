/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { productLineItemTags } from '$app/common/helpers/line-item-tags';
import { useClientResolver } from '$app/common/hooks/clients/useClientResolver';
import { useCurrentCompany } from '$app/common/hooks/useCurrentCompany';
import { useResolveCurrency } from '$app/common/hooks/useResolveCurrency';
import { InvoiceItem } from '$app/common/interfaces/invoice-item';
import { Product } from '$app/common/interfaces/product';
import {
  ProductTableResource,
  RelationType,
} from '../components/ProductsTable';

interface Props {
  relationType: RelationType;
  resource: ProductTableResource;
  type: 'product' | 'task';
  onChange: (index: number, lineItem: InvoiceItem) => unknown;
  withOptionalLines?: boolean;
}

export function useHandleProductChange(props: Props) {
  const company = useCurrentCompany();

  const resolveCurrency = useResolveCurrency();
  const resolveClient = useClientResolver();

  const resource = props.resource;

  return async (
    index: number,
    product_key: string,
    product: Product | null
  ) => {
    const lineItem = { ...resource.line_items[index] };

    lineItem.product_key = product?.product_key || product_key;

    if (!product) {
      // When we deal with inline product key
      // keep everything but the name.

      return props.onChange(index, lineItem);
    }

    const currentPrice =
      product?.cost > 0 && props.relationType === 'vendor_id'
        ? product?.cost
        : product?.price || 0;

    // Task lines are additive only: they carry logged hours, rate and manual
    // entries, so a service fills only what is still empty. Product lines take
    // the selected product's values, replacing the previous product's.
    const additive = props.type === 'task';

    const shouldFill = (populated: boolean) => !additive || !populated;

    if (company.fill_products && shouldFill(Boolean(lineItem.quantity))) {
      if (!company?.enable_product_quantity) {
        lineItem.quantity = 1;
      } else {
        lineItem.quantity = company?.default_quantity
          ? 1
          : (product?.quantity ?? 1);
      }
    }

    if (company.fill_products && shouldFill(Boolean(lineItem.cost))) {
      if (resource.client_id) {
        // Use client from resource if available to avoid permission issues
        const clientPromise =
          'client' in resource && resource.client
            ? Promise.resolve(resource.client)
            : resolveClient.find(resource.client_id).catch(() => null);

        await clientPromise.then((client) => {
          if (!client) {
            // Fall back to current price if client not available
            lineItem.cost = currentPrice;
            return;
          }

          const clientCurrencyId = client.settings.currency_id;

          if (
            company.convert_products &&
            clientCurrencyId !== company.settings.currency_id
          ) {
            const clientCurrency = resolveCurrency(clientCurrencyId);
            const companyCurrency = resolveCurrency(
              company.settings.currency_id
            );

            if (clientCurrency && companyCurrency) {
              lineItem.cost =
                currentPrice *
                (clientCurrency.exchange_rate / companyCurrency.exchange_rate);
            }
          } else {
            lineItem.cost = currentPrice;
          }
        });
      } else {
        lineItem.cost = currentPrice;
      }
    }

    const fillNotes = additive || company.fill_products;

    if (fillNotes && product?.notes && shouldFill(Boolean(lineItem.notes))) {
      lineItem.notes = product.notes;
    }

    if (shouldFill(Boolean(lineItem.tax_name1 || lineItem.tax_rate1))) {
      lineItem.tax_name1 = product?.tax_name1 || '';
      lineItem.tax_rate1 = product?.tax_rate1 || 0;
    }

    if (shouldFill(Boolean(lineItem.tax_name2 || lineItem.tax_rate2))) {
      lineItem.tax_name2 = product?.tax_name2 || '';
      lineItem.tax_rate2 = product?.tax_rate2 || 0;
    }

    if (shouldFill(Boolean(lineItem.tax_name3 || lineItem.tax_rate3))) {
      lineItem.tax_name3 = product?.tax_name3 || '';
      lineItem.tax_rate3 = product?.tax_rate3 || 0;
    }

    if (shouldFill(Boolean(lineItem.custom_value1))) {
      lineItem.custom_value1 = product?.custom_value1 || '';
    }

    if (shouldFill(Boolean(lineItem.custom_value2))) {
      lineItem.custom_value2 = product?.custom_value2 || '';
    }

    if (shouldFill(Boolean(lineItem.custom_value3))) {
      lineItem.custom_value3 = product?.custom_value3 || '';
    }

    if (shouldFill(Boolean(lineItem.custom_value4))) {
      lineItem.custom_value4 = product?.custom_value4 || '';
    }

    // '1' is the default tax category, so it counts as not populated.
    if (shouldFill(Boolean(lineItem.tax_id && lineItem.tax_id !== '1'))) {
      lineItem.tax_id = product?.tax_id || '1';
    }

    if (shouldFill(Boolean(lineItem.product_cost))) {
      lineItem.product_cost = product?.cost;
    }

    if (import.meta.env.VITE_DISABLE_QUICKBOOKS_INTEGRATION !== 'true') {
      if (shouldFill(Boolean(lineItem.income_account_id))) {
        lineItem.income_account_id = product?.income_account_id || '';
      }
    }

    if (shouldFill(Boolean(lineItem.tags))) {
      lineItem.tags = productLineItemTags(product);
    }

    if (props.withOptionalLines && product.is_optional) {
      lineItem.is_optional = true;
    }

    return props.onChange(index, lineItem);
  };
}
