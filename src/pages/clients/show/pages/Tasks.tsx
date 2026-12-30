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
import { Task } from '$app/common/interfaces/task';
import { useClientQuery } from '$app/common/queries/clients';
import { DataTable } from '$app/components/DataTable';
import {
  defaultColumns,
  useActions,
  useAllTaskColumns,
  useCustomBulkActions,
  useTaskColumns,
  useTaskFilters,
} from '$app/pages/tasks/common/hooks';
import { useResolveTaskRate } from '$app/pages/tasks/common/hooks/useResolveTaskRate';
import { useShowEditOption } from '$app/pages/tasks/common/hooks/useShowEditOption';
import { ClientColumnsPicker } from '../components/ClientColumnsPicker';

export default function Tasks() {
  const { id } = useParams();

  const hasPermission = useHasPermission();

  const { data: client } = useClientQuery({ id, enabled: true });

  const columns = useTaskColumns('clientTask');

  const taskColumns = useAllTaskColumns();

  const filters = useTaskFilters();

  const actions = useActions();

  const customBulkActions = useCustomBulkActions();

  const showEditOption = useShowEditOption();

  const resolveTaskRate = useResolveTaskRate();

  return (
    <DataTable
      resource="task"
      endpoint={route(
        '/api/v1/tasks?include=status,client,client.group_settings,project,user,assigned_user,tags&client_id=:id&sort=id|desc',
        {
          id,
        }
      )}
      columns={columns}
      customFilters={filters}
      customActions={actions}
      customBulkActions={customBulkActions}
      customFilterPlaceholder="status"
      withResourcefulActions
      bulkRoute="/api/v1/tasks/bulk"
      linkToCreate={route('/tasks/create?client=:id&rate=:rate', {
        id: id,
        rate: client ? resolveTaskRate(client) : '',
      })}
      linkToEdit="/tasks/:id/edit"
      excludeColumns={['client_id']}
      showEdit={(task: Task) => showEditOption(task)}
      linkToCreateGuards={[permission('create_task')]}
      hideEditableOptions={!hasPermission('edit_task')}
      withoutPageAsPreference
      rightSide={
        <ClientColumnsPicker
          table="clientTask"
          columns={taskColumns}
          defaultColumns={defaultColumns}
        />
      }
      withRecordScopedFilters
      recordScopeId={id}
      savedViewsTable="clientTask"
    />
  );
}
