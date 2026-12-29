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
import { EntityState } from '$app/common/enums/entity-state';
import { permission } from '$app/common/guards/guards/permission';
import { getEntityState } from '$app/common/helpers';
import { route } from '$app/common/helpers/route';
import { useHasPermission } from '$app/common/hooks/permissions/useHasPermission';
import { useTableColumns } from '$app/common/hooks/useTableColumns';
import { Payment } from '$app/common/interfaces/payment';
import { DataTable } from '$app/components/DataTable';
import { showDeletePaymentAction } from '$app/pages/payments/common/helpers/show-delete-payment-action';
import { useActions } from '$app/pages/payments/common/hooks/useActions';
import {
  defaultColumns,
  useAllPaymentColumns,
  usePaymentColumns,
} from '$app/pages/payments/common/hooks/usePaymentColumns';
import { usePaymentFilters } from '$app/pages/payments/common/hooks/usePaymentFilters';
import { ClientColumnsPicker } from '../components/ClientColumnsPicker';

export default function Payments() {
  const { id } = useParams();

  const hasPermission = useHasPermission();

  const columns = usePaymentColumns('clientPayment');

  const paymentColumns = useAllPaymentColumns();

  const selectedColumns = useTableColumns('clientPayment', defaultColumns);

  const filters = usePaymentFilters();

  const actions = useActions();

  const shouldIncludeTags = selectedColumns.includes('tags');

  return (
    <DataTable
      resource="payment"
      endpoint={route(
        `/api/v1/payments?include=client,invoices${
          shouldIncludeTags ? ',tags' : ''
        }&client_id=:id&sort=id|desc`,
        { id }
      )}
      columns={columns}
      customActions={actions}
      customFilters={filters}
      customFilterPlaceholder="status"
      withResourcefulActions
      bulkRoute="/api/v1/payments/bulk"
      linkToCreate={route('/payments/create?client=:id', { id })}
      linkToEdit="/payments/:id/edit"
      excludeColumns={['client_id']}
      showRestore={(resource: Payment) => !resource.is_deleted}
      showDelete={(resource: Payment) => showDeletePaymentAction(resource)}
      linkToCreateGuards={[permission('create_payment')]}
      hideEditableOptions={!hasPermission('edit_payment')}
      showRestoreBulk={(selectedPayments) =>
        selectedPayments.every(
          (payment) => getEntityState(payment) === EntityState.Archived
        )
      }
      withoutPageAsPreference
      rightSide={
        <ClientColumnsPicker
          table="clientPayment"
          columns={paymentColumns}
          defaultColumns={defaultColumns}
        />
      }
      withRecordScopedFilters
      recordScopeId={id}
      savedViewsTable="clientPayment"
    />
  );
}
