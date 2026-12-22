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
import { useTranslation } from 'react-i18next';
import { useColorScheme } from '$app/common/colors';
import {
  SavedView,
  SavedViewSnapshot,
} from '$app/common/interfaces/saved-view';
import { DeleteSavedViewModal } from './DeleteSavedViewModal';
import { RenameSavedViewModal } from './RenameSavedViewModal';
import { SavedViewIconModal } from './SavedViewIconModal';
import { SavedViewRow } from './SavedViewRow';

interface Props {
  savedViews: SavedView[];
  currentSnapshot: SavedViewSnapshot;
  isSaving: boolean;
  onSave: (
    updatedViews: SavedView[],
    successMessage: string,
    onSuccess?: () => void
  ) => void;
  onApply: (snapshot: SavedViewSnapshot) => void;
}

export function SavedViewsList(props: Props) {
  const [t] = useTranslation();

  const colors = useColorScheme();

  const { savedViews, currentSnapshot, isSaving, onSave, onApply } = props;

  const [viewBeforeUpdate, setViewBeforeUpdate] = useState<SavedView>();
  const [viewToChangeIcon, setViewToChangeIcon] = useState<SavedView>();
  const [viewToRename, setViewToRename] = useState<SavedView>();
  const [viewToDelete, setViewToDelete] = useState<SavedView>();

  const saveView = (updatedView: SavedView, onSuccess?: () => void) => {
    onSave(
      savedViews.map((view) =>
        view.id === updatedView.id ? updatedView : view
      ),
      'view_updated',
      onSuccess
    );
  };

  const handleUpdate = (view: SavedView) => {
    saveView({ ...view, snapshot: currentSnapshot }, () =>
      setViewBeforeUpdate(view)
    );
  };

  const handleUndo = (view: SavedView) => {
    if (!viewBeforeUpdate) {
      return;
    }

    saveView({ ...view, snapshot: viewBeforeUpdate.snapshot }, () =>
      setViewBeforeUpdate(undefined)
    );
  };

  const handleChangeIcon = (icon: string | undefined) => {
    if (viewToChangeIcon) {
      saveView({ ...viewToChangeIcon, icon });
    }

    setViewToChangeIcon(undefined);
  };

  const handleRename = (name: string) => {
    if (viewToRename && viewToRename.name !== name) {
      saveView({ ...viewToRename, name });
    }

    setViewToRename(undefined);
  };

  const handleDelete = () => {
    onSave(
      savedViews.filter((view) => view.id !== viewToDelete?.id),
      'view_deleted'
    );

    setViewToDelete(undefined);
  };

  return (
    <>
      {savedViews.length > 0 ? (
        <div className="flex flex-col space-y-2 max-h-96 overflow-y-auto">
          {savedViews.map((view) => (
            <SavedViewRow
              key={view.id}
              view={view}
              isSaving={isSaving}
              isUndoVisible={viewBeforeUpdate?.id === view.id}
              onApply={() => onApply(view.snapshot)}
              onChangeIcon={() => setViewToChangeIcon(view)}
              onUpdate={() => handleUpdate(view)}
              onUndo={() => handleUndo(view)}
              onRename={() => setViewToRename(view)}
              onDelete={() => setViewToDelete(view)}
            />
          ))}
        </div>
      ) : (
        <span className="py-4 text-center" style={{ color: colors.$17 }}>
          {t('no_saved_views_for_entity')}
        </span>
      )}

      {viewToChangeIcon && (
        <SavedViewIconModal
          currentIcon={viewToChangeIcon.icon}
          onClose={() => setViewToChangeIcon(undefined)}
          onSelect={handleChangeIcon}
        />
      )}

      {viewToRename && (
        <RenameSavedViewModal
          currentName={viewToRename.name}
          onClose={() => setViewToRename(undefined)}
          onSave={handleRename}
        />
      )}

      {viewToDelete && (
        <DeleteSavedViewModal
          name={viewToDelete.name}
          onClose={() => setViewToDelete(undefined)}
          onDelete={handleDelete}
        />
      )}
    </>
  );
}
