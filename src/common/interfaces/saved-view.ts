/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { DateRangeEntry } from '$app/components/DataTable';

export interface SavedViewSnapshot {
  filter?: string;
  customFilter: string[];
  status: string[];
  sort: string;
  sortedBy?: string;
  dateRanges: DateRangeEntry[];
  filterColumnsValues: Record<string, string[]>;
  columns: string[];
}

export interface SavedView {
  id: string;
  name: string;
  icon?: string;
  is_default?: boolean;
  snapshot: SavedViewSnapshot;
}
