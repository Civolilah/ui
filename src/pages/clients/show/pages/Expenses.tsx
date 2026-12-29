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
  useAllExpenseColumns,
  useExpenseColumns,
  useExpenseFilters,
} from '$app/pages/expenses/common/hooks';
import { ClientColumnsPicker } from '../components/ClientColumnsPicker';

export default function Expenses() {
  const { id } = useParams();

  const hasPermission = useHasPermission();

  const columns = useExpenseColumns('clientExpense');

  const expenseColumns = useAllExpenseColumns();

  const selectedColumns = useTableColumns('clientExpense', defaultColumns);

  const filters = useExpenseFilters();

  const actions = useActions();

  const shouldIncludeTags = selectedColumns.includes('tags');

  return (
    <DataTable
      resource="expense"
      endpoint={route(
        `/api/v1/expenses?include=client,vendor,category,project${
          shouldIncludeTags ? ',tags' : ''
        }&client_id=:id&sort=id|desc`,
        {
          id,
        }
      )}
      columns={columns}
      customFilters={filters}
      customActions={actions}
      customFilterPlaceholder="status"
      withResourcefulActions
      bulkRoute="/api/v1/expenses/bulk"
      linkToCreate={route('/expenses/create?client=:id', { id })}
      linkToEdit="/expenses/:id/edit"
      excludeColumns={['client_id']}
      linkToCreateGuards={[permission('create_expense')]}
      hideEditableOptions={!hasPermission('edit_expense')}
      withoutPageAsPreference
      rightSide={
        <ClientColumnsPicker
          table="clientExpense"
          columns={expenseColumns}
          defaultColumns={defaultColumns}
        />
      }
      withRecordScopedFilters
      recordScopeId={id}
      savedViewsTable="clientExpense"
    />
  );
}
