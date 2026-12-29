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
import { ReactTableColumns, useReactSettings } from './useReactSettings';

const MAIN_TABLES: Partial<Record<ReactTableColumns, ReactTableColumns>> = {
  clientInvoice: 'invoice',
  clientQuote: 'quote',
  clientPayment: 'payment',
  clientRecurringInvoice: 'recurringInvoice',
  clientCredit: 'credit',
  clientProject: 'project',
  clientTask: 'task',
  clientExpense: 'expense',
  clientRecurringExpense: 'recurringExpense',
};

export function useTableColumns(
  table: ReactTableColumns,
  defaultColumns: string[]
) {
  const { react_table_columns: tableColumns } = useReactSettings();

  const mainTable = MAIN_TABLES[table];
  const savedColumns = tableColumns?.[table];

  if (savedColumns) {
    return savedColumns;
  }

  if (!mainTable) {
    return defaultColumns;
  }

  return omitClientColumns(tableColumns?.[mainTable] || defaultColumns);
}
