/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { useState } from 'react';
import { toast } from '$app/common/helpers/toast/toast';
import { SavedView } from '$app/common/interfaces/saved-view';
import {
  ReactTableColumns,
  useReactSettings,
  useSaveReactSettings,
  useUpdateReactSettings,
} from './useReactSettings';

export function useSavedViews(table: ReactTableColumns) {
  const reactSettings = useReactSettings();
  const saveSettings = useSaveReactSettings();
  const updateSettings = useUpdateReactSettings();

  const [isSaving, setIsSaving] = useState<boolean>(false);

  const savedViews: SavedView[] = [
    { id: '1', name: 'Unpaid invoices', icon: 'money' },
    { id: '2', name: 'Overdue this month', icon: 'alarm' },
    { id: '3', name: 'Drafts to send', icon: 'email' },
    {
      id: '4',
      name: 'Large invoices from last quarter that need a follow-up call',
      icon: 'star',
    },
    { id: '5', name: 'Everything' },
  ].map((view) => ({
    ...view,
    snapshot: {
      customFilter: [],
      status: ['active'],
      sort: 'id|desc',
      dateRanges: [],
      filterColumnsValues: {},
      columns: reactSettings.react_table_columns?.[table] as string[],
    },
  }));

  const saveViews = (
    updatedViews: SavedView[],
    successMessage: string,
    onSuccess?: () => void
  ) => {
    toast.processing();
    setIsSaving(true);

    saveSettings(`saved_views.${table}`, updatedViews)
      .then(() => {
        toast.success(successMessage);
        onSuccess?.();
      })
      .catch(() => updateSettings(`saved_views.${table}`, savedViews))
      .finally(() => setIsSaving(false));
  };

  const saveColumns = (columns: string[]) => {
    if (Array.isArray(reactSettings.react_table_columns)) {
      updateSettings('react_table_columns', {});
    }

    saveSettings(`react_table_columns.${table}`, columns).catch(
      () => undefined
    );
  };

  return { savedViews, isSaving, saveViews, saveColumns };
}
