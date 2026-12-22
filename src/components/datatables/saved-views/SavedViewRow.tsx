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
import { SavedView } from '$app/common/interfaces/saved-view';
import { Pencil } from '$app/components/icons/Pencil';
import { Refresh } from '$app/components/icons/Refresh';
import { Trash } from '$app/components/icons/Trash';
import { SavedViewActionButton } from './SavedViewActionButton';
import { SavedViewLabel } from './SavedViewLabel';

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
  onUpdate: () => void;
  onUndo: () => void;
  onEdit: () => void;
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
    onUpdate,
    onUndo,
    onEdit,
    onDelete,
  } = props;

  return (
    <div
      className="flex items-center gap-x-1 border-b p-1.5 last:border-b-0"
      style={{ borderColor: colors.$24 }}
    >
      <ApplyButton
        type="button"
        className="min-w-0 flex-1 rounded-md p-1.5 text-left"
        theme={{ hoverColor: colors.$20 }}
        onClick={onApply}
      >
        <SavedViewLabel name={view.name} icon={view.icon} />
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
        <Refresh size="1rem" color="currentColor" />
      </SavedViewActionButton>

      <SavedViewActionButton
        label={t('edit')}
        disabled={isSaving}
        onClick={onEdit}
      >
        <Pencil size="1.1rem" color="currentColor" />
      </SavedViewActionButton>

      <SavedViewActionButton
        label={t('delete')}
        hoverColor="#ef4444"
        disabled={isSaving}
        onClick={onDelete}
      >
        <Trash size="1.1rem" color="currentColor" />
      </SavedViewActionButton>
    </div>
  );
}
