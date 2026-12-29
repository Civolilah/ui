/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { isEqual } from 'lodash';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { v4 } from 'uuid';
import { useColorScheme } from '$app/common/colors';
import { DEFAULT_SAVED_VIEW_ICON } from '$app/common/constants/saved-view-icons';
import { ReactTableColumns } from '$app/common/hooks/useReactSettings';
import { useSavedViews } from '$app/common/hooks/useSavedViews';
import {
  SavedView,
  SavedViewSnapshot,
} from '$app/common/interfaces/saved-view';
import { Button } from '$app/components/forms';
import { Icon } from '$app/components/icons/Icon';
import { Modal } from '$app/components/Modal';
import { DeleteSavedView } from './DeleteSavedView';
import { SavedViewForm } from './SavedViewForm';
import { SavedViewsList } from './SavedViewsList';

type Step = 'list' | 'form' | 'delete';

interface Props {
  table: ReactTableColumns;
  currentSnapshot: SavedViewSnapshot;
  onApply: (snapshot: SavedViewSnapshot) => void;
}

export function SavedViews(props: Props) {
  const [t] = useTranslation();

  const colors = useColorScheme();

  const { table, currentSnapshot, onApply } = props;

  const { savedViews, isSaving, saveViews, saveColumns } = useSavedViews(table);

  const [step, setStep] = useState<Step>('list');
  const [selectedView, setSelectedView] = useState<SavedView>();
  const [viewBeforeUpdate, setViewBeforeUpdate] = useState<SavedView>();
  const [isModalVisible, setIsModalVisible] = useState<boolean>(false);

  const titles: Record<Step, string> = {
    list: t('saved_views'),
    form: selectedView ? t('edit') : t('new_view'),
    delete: t('delete_view'),
  };

  const handleChangeStep = (nextStep: Step, view?: SavedView) => {
    setSelectedView(view);
    setStep(nextStep);
  };

  const handleOpen = () => {
    handleChangeStep(savedViews.length ? 'list' : 'form');
    setViewBeforeUpdate(undefined);
    setIsModalVisible(true);
  };

  const handleReturnToList = (views: SavedView[]) => {
    if (views.length) {
      setStep('list');
      return;
    }

    setIsModalVisible(false);
  };

  const handleReplace = (updatedView: SavedView, onSuccess: () => void) => {
    const updatedViews = savedViews.map((view) =>
      view.id === updatedView.id ? updatedView : view
    );

    saveViews(updatedViews, 'view_updated', onSuccess);
  };

  const handleSave = (name: string, icon: string | undefined) => {
    const handleSuccess = () => setStep('list');

    if (selectedView) {
      handleReplace({ ...selectedView, name, icon }, handleSuccess);
      return;
    }

    const newView = { id: v4(), name, icon, snapshot: currentSnapshot };

    saveViews([...savedViews, newView], 'view_saved', handleSuccess);
  };

  const handleUpdate = (view: SavedView) => {
    handleReplace({ ...view, snapshot: currentSnapshot }, () =>
      setViewBeforeUpdate(view)
    );
  };

  const handleUndo = (view: SavedView) => {
    if (!viewBeforeUpdate) {
      return;
    }

    handleReplace({ ...view, snapshot: viewBeforeUpdate.snapshot }, () =>
      setViewBeforeUpdate(undefined)
    );
  };

  const handleToggleDefault = (view: SavedView) => {
    const updatedViews = savedViews.map((savedView) => ({
      ...savedView,
      is_default: savedView.id === view.id && !view.is_default,
    }));

    saveViews(updatedViews, 'view_updated');
  };

  const handleDelete = () => {
    const remainingViews = savedViews.filter(
      (view) => view.id !== selectedView?.id
    );

    saveViews(remainingViews, 'view_deleted');
    handleReturnToList(remainingViews);
  };

  const handleApply = (view: SavedView) => {
    if (!isEqual(view.snapshot.columns, currentSnapshot.columns)) {
      saveColumns(view.snapshot.columns);
    }

    onApply(view.snapshot);
    setIsModalVisible(false);
  };

  return (
    <>
      <Modal
        title={titles[step]}
        size="small"
        visible={isModalVisible}
        onClose={setIsModalVisible}
        overflowVisible
      >
        {step === 'list' && (
          <SavedViewsList
            savedViews={savedViews}
            isSaving={isSaving}
            viewBeforeUpdate={viewBeforeUpdate}
            onApply={handleApply}
            onUpdate={handleUpdate}
            onUndo={handleUndo}
            onEdit={(view) => handleChangeStep('form', view)}
            onToggleDefault={handleToggleDefault}
            onDelete={(view) => handleChangeStep('delete', view)}
            onCreate={() => handleChangeStep('form')}
          />
        )}

        {step === 'form' && (
          <SavedViewForm
            view={selectedView}
            isSaving={isSaving}
            onSave={handleSave}
            onCancel={() => handleReturnToList(savedViews)}
          />
        )}

        {step === 'delete' && selectedView && (
          <DeleteSavedView
            view={selectedView}
            onDelete={handleDelete}
            onCancel={() => setStep('list')}
          />
        )}
      </Modal>

      <Button
        className="shadow-sm"
        type="secondary"
        behavior="button"
        onClick={handleOpen}
      >
        <div className="flex items-center space-x-2">
          <Icon element={DEFAULT_SAVED_VIEW_ICON} color={colors.$3} />

          <span className="hidden 2xl:flex">{t('views')}</span>
        </div>
      </Button>
    </>
  );
}
