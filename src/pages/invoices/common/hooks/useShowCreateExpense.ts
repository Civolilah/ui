/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { InvoiceStatus } from '$app/common/enums/invoice-status';
import { ModuleBitmask } from '$app/common/enums/module-bitmask';
import { useEnabled } from '$app/common/guards/guards/enabled';
import { useHasPermission } from '$app/common/hooks/permissions/useHasPermission';
import { useEntityAssigned } from '$app/common/hooks/useEntityAssigned';
import { Invoice } from '$app/common/interfaces/invoice';

export function useShowCreateExpense(invoice: Invoice | undefined) {
  const enabled = useEnabled();
  const hasPermission = useHasPermission();
  const entityAssigned = useEntityAssigned();

  const isCancelled = invoice?.status_id === InvoiceStatus.Cancelled;
  const isReadOnly = Boolean(invoice?.is_locked) || isCancelled;
  const canEditInvoice =
    !invoice?.id || hasPermission('edit_invoice') || entityAssigned(invoice);

  return (
    enabled(ModuleBitmask.Expenses) &&
    hasPermission('create_expense') &&
    canEditInvoice &&
    !isReadOnly
  );
}
