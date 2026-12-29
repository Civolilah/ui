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

export function useSavedViews(table: ReactTableColumns | undefined) {
  const reactSettings = useReactSettings();
  const saveSettings = useSaveReactSettings();
  const updateSettings = useUpdateReactSettings();

  const [isSaving, setIsSaving] = useState<boolean>(false);

  const savedViews = (table && reactSettings.saved_views?.[table]) ?? [];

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
