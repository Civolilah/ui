/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { createContext, isValidElement, ReactElement, useContext } from 'react';
import { useTranslation } from 'react-i18next';
import { MdArchive, MdDelete, MdEdit, MdRestore } from 'react-icons/md';
import { route } from '$app/common/helpers/route';
import { Divider } from '../cards/Divider';
import { ResourceAction } from '../DataTable';
import { DropdownElement } from '../dropdown/DropdownElement';
import { Icon } from '../icons/Icon';

interface DataTableRowActionsContextValue {
  linkToEdit?: string;
  customActions?: ResourceAction<any>[];
  bottomActionsKeys: string[];
  showEdit?: (resource: any) => boolean;
  showArchive?: (resource: any) => boolean;
  showRestore?: (resource: any) => boolean;
  showDelete?: (resource: any) => boolean;
  onBulkAction: (action: 'archive' | 'restore' | 'delete', id: string) => void;
}

export const DataTableRowActionsContext =
  createContext<DataTableRowActionsContextValue | null>(null);

interface Props {
  resource: any;
}

export function DataTableRowActions({ resource }: Props) {
  const [t] = useTranslation();

  const context = useContext(DataTableRowActionsContext);

  if (!context) {
    return null;
  }

  const {
    linkToEdit,
    customActions,
    bottomActionsKeys,
    showEdit,
    showArchive,
    showRestore,
    showDelete,
    onBulkAction,
  } = context;

  const isEditAllowed = showEdit ? showEdit(resource) : true;
  const isArchiveAllowed = showArchive ? showArchive(resource) : true;
  const isRestoreAllowed = showRestore ? showRestore(resource) : true;
  const isDeleteAllowed = showDelete ? showDelete(resource) : true;

  const actions = (customActions ?? []).map((action) => {
    return action(resource);
  });

  const isBottomAction = (action: ReactElement) => {
    return bottomActionsKeys.includes(action?.key?.toString() || '');
  };

  return (
    <>
      {linkToEdit && isEditAllowed && (
        <DropdownElement
          to={route(linkToEdit, { id: resource.id })}
          icon={<Icon element={MdEdit} />}
        >
          {t('edit')}
        </DropdownElement>
      )}

      {linkToEdit && isEditAllowed && actions.some(isValidElement) && (
        <Divider withoutPadding />
      )}

      {actions.map(
        (action, index) =>
          !isBottomAction(action) && <div key={index}>{action}</div>
      )}

      {customActions && isRestoreAllowed && <Divider withoutPadding />}

      {resource.archived_at === 0 && isArchiveAllowed && (
        <DropdownElement
          onClick={() => onBulkAction('archive', resource.id)}
          icon={<Icon element={MdArchive} />}
        >
          {t('archive')}
        </DropdownElement>
      )}

      {resource.archived_at > 0 && isRestoreAllowed && (
        <DropdownElement
          onClick={() => onBulkAction('restore', resource.id)}
          icon={<Icon element={MdRestore} />}
        >
          {t('restore')}
        </DropdownElement>
      )}

      {!resource.is_deleted && isDeleteAllowed && (
        <DropdownElement
          onClick={() => onBulkAction('delete', resource.id)}
          icon={<Icon element={MdDelete} />}
        >
          {t('delete')}
        </DropdownElement>
      )}

      {actions.map(
        (action, index) =>
          isBottomAction(action) && <div key={index}>{action}</div>
      )}
    </>
  );
}
