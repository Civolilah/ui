/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import {
  InvoiceItem,
  InvoiceItemType,
} from '$app/common/interfaces/invoice-item';

export const canLinkExpense = (lineItem: InvoiceItem) => {
  const isProduct = lineItem.type_id === InvoiceItemType.Product;
  const isFilled = Boolean(lineItem.product_key || lineItem.notes);

  return isProduct && isFilled && !lineItem.expense_id;
};
