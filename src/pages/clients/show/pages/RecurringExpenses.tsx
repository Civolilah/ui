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
  useAllRecurringExpenseColumns,
  useRecurringExpenseColumns,
} from '$app/pages/recurring-expenses/common/hooks';
import { ClientColumnsPicker } from '../components/ClientColumnsPicker';

export default function RecurringExpenses() {
  const { id } = useParams();

  const hasPermission = useHasPermission();

  const columns = useRecurringExpenseColumns('clientRecurringExpense');

  const recurringExpenseColumns = useAllRecurringExpenseColumns();

  const selectedColumns = useTableColumns(
    'clientRecurringExpense',
    defaultColumns
  );

  const actions = useActions();

  const shouldIncludeTags = selectedColumns.includes('tags');

  return (
    <DataTable
      resource="recurring_expense"
      endpoint={route(
        `/api/v1/recurring_expenses?include=client,vendor${
          shouldIncludeTags ? ',tags' : ''
        }&client_id=:id&sort=id|desc`,
        { id }
      )}
      columns={columns}
      customActions={actions}
      withResourcefulActions
      bulkRoute="/api/v1/recurring_expenses/bulk"
      linkToCreate={route('/recurring_expenses/create?client=:id', { id })}
      linkToEdit="/recurring_expenses/:id/edit"
      excludeColumns={['client_id']}
      linkToCreateGuards={[permission('create_recurring_expense')]}
      hideEditableOptions={!hasPermission('edit_recurring_expense')}
      withoutPageAsPreference
      rightSide={
        <ClientColumnsPicker
          table="clientRecurringExpense"
          columns={recurringExpenseColumns}
          defaultColumns={defaultColumns}
        />
      }
      withRecordScopedFilters
      recordScopeId={id}
      savedViewsTable="clientRecurringExpense"
    />
  );
}
