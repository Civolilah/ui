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
  useAllCreditColumns,
  useCreditColumns,
} from '$app/pages/credits/common/hooks';
import { useCreditsFilters } from '$app/pages/credits/common/hooks/useCreditsFilters';
import { useCustomBulkActions } from '$app/pages/credits/common/hooks/useCustomBulkActions';
import { ClientColumnsPicker } from '../components/ClientColumnsPicker';

export default function Credits() {
  const { id } = useParams();

  const hasPermission = useHasPermission();

  const columns = useCreditColumns('clientCredit');

  const creditColumns = useAllCreditColumns();

  const filters = useCreditsFilters();

  const actions = useActions();

  const customBulkActions = useCustomBulkActions();

  const selectedColumns = useTableColumns('clientCredit', defaultColumns);

  const shouldIncludeTags = selectedColumns.includes('tags');

  const shouldIncludeLocation = selectedColumns.includes('location');

  return (
    <DataTable
      resource="credit"
      endpoint={route(
        `/api/v1/credits?include=client${shouldIncludeTags ? ',tags' : ''}${
          shouldIncludeLocation ? ',location' : ''
        }&client_id=:id&sort=id|desc`,
        { id }
      )}
      columns={columns}
      customActions={actions}
      customBulkActions={customBulkActions}
      customFilters={filters}
      customFilterPlaceholder="status"
      withResourcefulActions
      bulkRoute="/api/v1/credits/bulk"
      linkToCreate={route('/credits/create?client=:id', { id })}
      linkToEdit="/credits/:id/edit"
      excludeColumns={['client_id']}
      linkToCreateGuards={[permission('create_credit')]}
      hideEditableOptions={!hasPermission('edit_credit')}
      withoutPageAsPreference
      rightSide={
        <ClientColumnsPicker
          table="clientCredit"
          columns={creditColumns}
          defaultColumns={defaultColumns}
        />
      }
      withRecordScopedFilters
      recordScopeId={id}
      savedViewsTable="clientCredit"
    />
  );
}
