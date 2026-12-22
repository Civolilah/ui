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
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { v4 } from 'uuid';
import { useColorScheme } from '$app/common/colors';
import { DEFAULT_SAVED_VIEW_ICON } from '$app/common/constants/saved-view-icons';
import { ReactTableColumns } from '$app/common/hooks/useReactSettings';
import { useSavedViews } from '$app/common/hooks/useSavedViews';
import { SavedViewSnapshot } from '$app/common/interfaces/saved-view';
import { Button } from '$app/components/forms';
import { Icon } from '$app/components/icons/Icon';
import { Modal } from '$app/components/Modal';
import { CreateSavedView } from './CreateSavedView';
import { SavedViewsList } from './SavedViewsList';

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

  const nameInputRef = useRef<HTMLInputElement>(null);

  const [isModalVisible, setIsModalVisible] = useState<boolean>(false);

  const handleCreate = (
    name: string,
    icon: string | undefined,
    onSuccess: () => void
  ) => {
    const newView = { id: v4(), name, icon, snapshot: currentSnapshot };

    saveViews([...savedViews, newView], 'view_saved', onSuccess);
  };

  const handleApply = (snapshot: SavedViewSnapshot) => {
    if (!isEqual(snapshot.columns, currentSnapshot.columns)) {
      saveColumns(snapshot.columns);
    }

    onApply(snapshot);
    setIsModalVisible(false);
  };

  return (
    <>
      <Modal
        title={t('saved_views')}
        size="small"
        visible={isModalVisible}
        onClose={setIsModalVisible}
        initialFocusRef={nameInputRef}
      >
        <CreateSavedView
          nameInputRef={nameInputRef}
          isSaving={isSaving}
          onSave={handleCreate}
        />

        <SavedViewsList
          savedViews={savedViews}
          currentSnapshot={currentSnapshot}
          isSaving={isSaving}
          onSave={saveViews}
          onApply={handleApply}
        />
      </Modal>

      <Button
        className="shadow-sm"
        type="secondary"
        behavior="button"
        onClick={() => setIsModalVisible(true)}
      >
        <div className="flex items-center space-x-2">
          <Icon element={DEFAULT_SAVED_VIEW_ICON} color={colors.$3} />

          <span className="hidden 2xl:flex">{t('views')}</span>
        </div>
      </Button>
    </>
  );
}
