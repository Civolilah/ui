import { without } from 'lodash';
import { DateRangeEntry } from '$app/components/DataTable';

const CLIENT_COLUMNS = [
  'client',
  'client_city',
  'client_country',
  'client_postal_code',
  'client_state',
  'contact_email',
  'contact_name',
];

export const omitClientColumns = (columns: readonly string[]) => {
  return without(columns, ...CLIENT_COLUMNS);
};

export const normalizeColumnName = (columnName: string): string => {
  if (!columnName) return '';
  return columnName.trimEnd();
};

export function buildDateRangeQueryParameter(
  entries: DateRangeEntry[]
): string {
  return entries
    .filter((entry) => entry.startDate.length > 0 && entry.endDate.length > 0)
    .map((entry) => `${entry.column},${entry.startDate},${entry.endDate}`)
    .join('|');
}
