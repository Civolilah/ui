/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { useTranslation } from 'react-i18next';
import styled from 'styled-components';
import { useColorScheme } from '$app/common/colors';
import { getSavedViewIcon } from '$app/common/constants/saved-view-icons';
import { SavedView } from '$app/common/interfaces/saved-view';
import { Icon } from '$app/components/icons/Icon';
import { Pencil } from '$app/components/icons/Pencil';
import { Refresh } from '$app/components/icons/Refresh';
import { Trash } from '$app/components/icons/Trash';
import { SavedViewActionButton } from './SavedViewActionButton';

const ApplyButton = styled.button`
  &:hover {
    background-color: ${({ theme }) => theme.hoverColor};
  }
`;

interface Props {
  view: SavedView;
  isSaving: boolean;
  isUndoVisible: boolean;
  onApply: () => void;
  onChangeIcon: () => void;
  onUpdate: () => void;
  onUndo: () => void;
  onRename: () => void;
  onDelete: () => void;
}

export function SavedViewRow(props: Props) {
  const [t] = useTranslation();

  const colors = useColorScheme();

  const {
    view,
    isSaving,
    isUndoVisible,
    onApply,
    onChangeIcon,
    onUpdate,
    onUndo,
    onRename,
    onDelete,
  } = props;

  return (
    <div
      className="flex items-center gap-x-1 rounded-md border p-1"
      style={{ borderColor: colors.$24 }}
    >
      <SavedViewActionButton
        label={t('choose_icon')}
        disabled={isSaving}
        onClick={onChangeIcon}
      >
        <Icon element={getSavedViewIcon(view.icon)} color={colors.$3} />
      </SavedViewActionButton>

      <ApplyButton
        type="button"
        className="min-w-0 flex-1 truncate rounded-md px-2 py-1.5 text-left"
        theme={{ hoverColor: colors.$20 }}
        onClick={onApply}
      >
        {view.name}
      </ApplyButton>

      {isUndoVisible && (
        <button
          type="button"
          className="px-2 underline disabled:cursor-not-allowed disabled:opacity-50"
          disabled={isSaving}
          onClick={onUndo}
        >
          {t('undo')}
        </button>
      )}

      <SavedViewActionButton
        label={t('update_view')}
        disabled={isSaving}
        onClick={onUpdate}
      >
        <Refresh size="1rem" color={colors.$3} />
      </SavedViewActionButton>

      <SavedViewActionButton
        label={t('rename')}
        disabled={isSaving}
        onClick={onRename}
      >
        <Pencil size="1rem" color="#2176FF" />
      </SavedViewActionButton>

      <SavedViewActionButton
        label={t('delete_view')}
        disabled={isSaving}
        onClick={onDelete}
      >
        <Trash size="1rem" color="#ef4444" />
      </SavedViewActionButton>
    </div>
  );
}
