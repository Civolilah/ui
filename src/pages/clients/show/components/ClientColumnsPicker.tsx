/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { omitClientColumns } from '$app/common/helpers/data-table';
import { ReactTableColumns } from '$app/common/hooks/useReactSettings';
import { DataTableColumnsPicker } from '$app/components/DataTableColumnsPicker';

interface Props {
  table: ReactTableColumns;
  columns: readonly string[];
  defaultColumns: string[];
}

export function ClientColumnsPicker(props: Props) {
  const { table, columns, defaultColumns } = props;

  return (
    <DataTableColumnsPicker
      table={table}
      columns={omitClientColumns(columns)}
      defaultColumns={omitClientColumns(defaultColumns)}
    />
  );
}
