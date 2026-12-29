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
import {
  MdCheck,
  MdDelete,
  MdEdit,
  MdRefresh,
  MdStar,
  MdStarOutline,
} from 'react-icons/md';
import styled from 'styled-components';
import { useColorScheme } from '$app/common/colors';
import { SavedView } from '$app/common/interfaces/saved-view';
import { Badge } from '$app/components/Badge';
import { Dropdown } from '$app/components/dropdown/Dropdown';
import { DropdownElement } from '$app/components/dropdown/DropdownElement';
import { Icon } from '$app/components/icons/Icon';
import { SavedViewLabel } from './SavedViewLabel';

const RowActions = styled.div``;

const Row = styled.div`
  &:hover:not(:has(${RowActions}:hover)) {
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
  onToggleDefault: () => void;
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
    onToggleDefault,
    onDelete,
  } = props;

  return (
    <Row
      className="flex cursor-pointer items-center gap-x-3 border-b px-3 py-2 first:rounded-t-md last:rounded-b-md last:border-b-0"
      style={{ borderColor: colors.$24 }}
      theme={{ hoverColor: colors.$20 }}
      onClick={onApply}
    >
      <div className="flex min-w-0 flex-1 items-center gap-x-2">
        <SavedViewLabel name={view.name} icon={view.icon} />

        {view.is_default && <Badge variant="primary">{t('default')}</Badge>}
      </div>

      <RowActions
        className="flex items-center gap-x-1"
        onClick={(event) => event.stopPropagation()}
      >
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

        <Dropdown label={t('actions')} variant="secondary" disabled={isSaving}>
          <DropdownElement onClick={onApply} icon={<Icon element={MdCheck} />}>
            {t('apply')}
          </DropdownElement>

          <DropdownElement onClick={onEdit} icon={<Icon element={MdEdit} />}>
            {t('edit')}
          </DropdownElement>

          <DropdownElement
            onClick={onUpdate}
            icon={<Icon element={MdRefresh} />}
          >
            {t('update_view')}
          </DropdownElement>

          <DropdownElement
            onClick={onToggleDefault}
            icon={<Icon element={view.is_default ? MdStarOutline : MdStar} />}
          >
            {view.is_default ? t('clear_default') : t('save_as_default')}
          </DropdownElement>

          <DropdownElement
            onClick={onDelete}
            icon={<Icon element={MdDelete} />}
          >
            {t('delete')}
          </DropdownElement>
        </Dropdown>
      </RowActions>
    </Row>
  );
}
