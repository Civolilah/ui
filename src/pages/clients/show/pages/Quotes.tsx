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
  useAllQuoteColumns,
  useQuoteColumns,
  useQuoteFilters,
} from '$app/pages/quotes/common/hooks';
import { useCustomBulkActions } from '$app/pages/quotes/common/hooks/useCustomBulkActions';
import { useFooterColumns } from '$app/pages/quotes/common/hooks/useFooterColumns';
import { ClientColumnsPicker } from '../components/ClientColumnsPicker';

export default function Quotes() {
  const { id } = useParams();

  const hasPermission = useHasPermission();

  const actions = useActions();
  const columns = useQuoteColumns('clientQuote');
  const quoteColumns = useAllQuoteColumns();
  const filters = useQuoteFilters();
  const { footerColumns } = useFooterColumns();
  const customBulkActions = useCustomBulkActions();
  const selectedColumns = useTableColumns('clientQuote', defaultColumns);
  const shouldIncludeTags = selectedColumns.includes('tags');
  const shouldIncludeLocation = selectedColumns.includes('location');

  return (
    <DataTable
      resource="quote"
      endpoint={route(
        `/api/v1/quotes?include=client${shouldIncludeTags ? ',tags' : ''}${
          shouldIncludeLocation ? ',location' : ''
        }&client_id=:id&sort=id|desc`,
        { id }
      )}
      columns={columns}
      footerColumns={footerColumns}
      customActions={actions}
      customBulkActions={customBulkActions}
      customFilters={filters}
      customFilterPlaceholder="status"
      withResourcefulActions
      bulkRoute="/api/v1/quotes/bulk"
      linkToCreate={route('/quotes/create?client=:id', { id })}
      linkToEdit="/quotes/:id/edit"
      excludeColumns={['client_id']}
      linkToCreateGuards={[permission('create_quote')]}
      hideEditableOptions={!hasPermission('edit_quote')}
      withoutPageAsPreference
      rightSide={
        <ClientColumnsPicker
          table="clientQuote"
          columns={quoteColumns}
          defaultColumns={defaultColumns}
        />
      }
      withRecordScopedFilters
      recordScopeId={id}
      savedViewsTable="clientQuote"
    />
  );
}
