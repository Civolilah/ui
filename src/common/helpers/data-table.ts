import { replaceEqualDeep } from '@tanstack/react-query';
import { get, keyBy } from 'lodash';
import { DateRangeEntry } from '$app/components/DataTable';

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

export const reuseUnchangedRows = (previous: any, next: any) => {
  const previousRows = get(previous, 'data.data');
  const nextRows = get(next, 'data.data');

  if (!Array.isArray(previousRows) || !Array.isArray(nextRows)) {
    return next;
  }

  const previousRowsById = keyBy(previousRows, 'id');

  const rows = nextRows.map((row) => {
    return replaceEqualDeep(previousRowsById[row.id], row);
  });

  return { ...next, data: { ...next.data, data: rows } };
};
