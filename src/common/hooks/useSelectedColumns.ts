/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { map, sortBy } from 'lodash';
import { useMemo } from 'react';
import { useColorScheme } from '$app/common/colors';
import { normalizeColumnName } from '$app/common/helpers/data-table';
import { useHasPermission } from '$app/common/hooks/permissions/useHasPermission';
import { useAccentColor } from '$app/common/hooks/useAccentColor';
import { useCurrentCompany } from '$app/common/hooks/useCurrentCompany';
import { useInvoiceEditorPaths } from '$app/common/hooks/useInvoiceEditor';
import { useStaticsQuery } from '$app/common/queries/statics';

interface Column {
  column: string;
  label: string;
}

export function useSelectedColumns<T extends Column>(
  columns: T[],
  selectedColumns: string[],
  additionalDependency?: unknown
) {
  const colors = useColorScheme();
  const company = useCurrentCompany();
  const accentColor = useAccentColor();
  const hasPermission = useHasPermission();
  const invoicePaths = useInvoiceEditorPaths();
  const { data: statics } = useStaticsQuery();

  const labels = map(columns, 'label').join();

  return useMemo(() => {
    const getPosition = ({ column }: T) => {
      return selectedColumns.indexOf(normalizeColumnName(column));
    };

    return sortBy(columns, getPosition).filter((column) => {
      return getPosition(column) !== -1;
    });
  }, [
    labels,
    selectedColumns.join(),
    colors,
    company,
    statics,
    accentColor,
    invoicePaths,
    hasPermission,
    additionalDependency,
  ]);
}
