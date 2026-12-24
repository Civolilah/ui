/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { useMemo } from 'react';
import { normalizeColumnName } from '$app/common/helpers/data-table';

export function useSelectedColumns<T extends { column: string }>(
  columns: T[],
  selectedColumns: string[],
  dependencies: unknown[]
) {
  return useMemo(() => {
    const resolvePosition = ({ column }: T) => {
      return selectedColumns.indexOf(normalizeColumnName(column));
    };

    return columns
      .filter((column) => resolvePosition(column) !== -1)
      .sort((a, b) => resolvePosition(a) - resolvePosition(b));
  }, [selectedColumns.join(), ...dependencies]);
}
