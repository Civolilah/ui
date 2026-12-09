/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { ReactTableColumns, useReactSettings } from './useReactSettings';

export function useShouldIncludeLocation(table: ReactTableColumns) {
  const reactSettings = useReactSettings();

  return Boolean(
    reactSettings?.react_table_columns?.[table]?.includes('location')
  );
}
