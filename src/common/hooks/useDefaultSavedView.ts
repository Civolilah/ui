/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { atom, useAtom } from 'jotai';
import { isEqual } from 'lodash';
import { useLocation } from 'react-router-dom';
import { useUnmount } from 'react-use';
import { SavedViewSnapshot } from '$app/common/interfaces/saved-view';
import { ReactTableColumns } from './useReactSettings';
import { useSavedViews } from './useSavedViews';

interface TableVisit {
  locationKey: string;
  snapshot: SavedViewSnapshot;
  currentPage: number;
}

const tableVisitsAtom = atom<Partial<Record<ReactTableColumns, TableVisit>>>(
  {}
);

interface Params {
  table: ReactTableColumns | undefined;
  currentSnapshot: SavedViewSnapshot;
  currentPage: number;
  arePreferencesApplied: boolean;
  onApply: (snapshot: SavedViewSnapshot, page?: number) => void;
}

export function useDefaultSavedView(params: Params) {
  const {
    table,
    currentSnapshot,
    currentPage,
    arePreferencesApplied,
    onApply,
  } = params;

  const location = useLocation();

  const { savedViews, saveColumns } = useSavedViews(table);

  const [tableVisits, setTableVisits] = useAtom(tableVisitsAtom);

  const defaultView = savedViews.find((view) => view.is_default);

  const applyDefaultView = () => {
    if (!table || !defaultView) {
      return;
    }

    const lastVisit = tableVisits[table];

    if (lastVisit?.locationKey === location.key) {
      onApply(lastVisit.snapshot, lastVisit.currentPage);
      return;
    }

    if (location.state?.withoutDefaultView) {
      return;
    }

    if (!isEqual(defaultView.snapshot.columns, currentSnapshot.columns)) {
      saveColumns(defaultView.snapshot.columns);
    }

    onApply(defaultView.snapshot);
  };

  useUnmount(() => {
    if (table && arePreferencesApplied) {
      setTableVisits((current) => ({
        ...current,
        [table]: {
          locationKey: location.key,
          snapshot: currentSnapshot,
          currentPage,
        },
      }));
    }
  });

  return { applyDefaultView };
}
