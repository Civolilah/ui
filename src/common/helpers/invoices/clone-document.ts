/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2026. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { cloneDeep } from 'lodash';
import { InvoiceItem } from '$app/common/interfaces/invoice-item';

export function cloneDocument<T extends { line_items?: InvoiceItem[] }>(
  source: T
): T {
  const cloned = cloneDeep(source);

  if (Array.isArray(cloned.line_items)) {
    cloned.line_items = cloned.line_items.map((item) => ({
      ...item,
      task_id: '',
      expense_id: '',
    }));
  }

  return cloned;
}
