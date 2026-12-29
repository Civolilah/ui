/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { useParams } from 'react-router-dom';
import { permission } from '$app/common/guards/guards/permission';
import { route } from '$app/common/helpers/route';
import { useHasPermission } from '$app/common/hooks/permissions/useHasPermission';
import { useTableColumns } from '$app/common/hooks/useTableColumns';
import { DataTable } from '$app/components/DataTable';
import {
  defaultColumns,
  useActions,
  useAllRecurringInvoiceColumns,
  useRecurringInvoiceColumns,
  useRecurringInvoiceFilters,
} from '$app/pages/recurring-invoices/common/hooks';
import { useFooterColumns } from '$app/pages/recurring-invoices/common/hooks/useFooterColumns';
import { ClientColumnsPicker } from '../components/ClientColumnsPicker';

export default function RecurringInvoices() {
  const { id } = useParams();

  const hasPermission = useHasPermission();

  const actions = useActions();
  const columns = useRecurringInvoiceColumns('clientRecurringInvoice');
  const recurringInvoiceColumns = useAllRecurringInvoiceColumns();
  const filters = useRecurringInvoiceFilters();
  const { footerColumns } = useFooterColumns();
  const selectedColumns = useTableColumns(
    'clientRecurringInvoice',
    defaultColumns
  );
  const shouldIncludeTags = selectedColumns.includes('tags');
  const shouldIncludeLocation = selectedColumns.includes('location');

  return (
    <DataTable
      resource="recurring_invoice"
      endpoint={route(
        `/api/v1/recurring_invoices?include=client${
          shouldIncludeTags ? ',tags' : ''
        }${
          shouldIncludeLocation ? ',location' : ''
        }&client_id=:id&sort=id|desc`,
        {
          id,
        }
      )}
      columns={columns}
      footerColumns={footerColumns}
      customActions={actions}
      customFilters={filters}
      customFilterPlaceholder="status"
      withResourcefulActions
      bulkRoute="/api/v1/recurring_invoices/bulk"
      linkToCreate={route('/recurring_invoices/create?client=:id', {
        id,
      })}
      linkToEdit="/recurring_invoices/:id/edit"
      excludeColumns={['client_id']}
      linkToCreateGuards={[permission('create_recurring_invoice')]}
      hideEditableOptions={!hasPermission('edit_recurring_invoice')}
      withoutPageAsPreference
      rightSide={
        <ClientColumnsPicker
          table="clientRecurringInvoice"
          columns={recurringInvoiceColumns}
          defaultColumns={defaultColumns}
        />
      }
      withRecordScopedFilters
      recordScopeId={id}
      savedViewsTable="clientRecurringInvoice"
    />
  );
}
