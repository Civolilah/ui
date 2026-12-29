/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import classNames from 'classnames';
import { useTranslation } from 'react-i18next';
import { useColorScheme } from '$app/common/colors';
import { SavedView } from '$app/common/interfaces/saved-view';
import { Button } from '$app/components/forms';
import { SavedViewRow } from './SavedViewRow';

interface Props {
  savedViews: SavedView[];
  isSaving: boolean;
  viewBeforeUpdate: SavedView | undefined;
  onApply: (view: SavedView) => void;
  onUpdate: (view: SavedView) => void;
  onUndo: (view: SavedView) => void;
  onEdit: (view: SavedView) => void;
  onToggleDefault: (view: SavedView) => void;
  onDelete: (view: SavedView) => void;
  onCreate: () => void;
}

export function SavedViewsList(props: Props) {
  const [t] = useTranslation();

  const colors = useColorScheme();

  const {
    savedViews,
    isSaving,
    viewBeforeUpdate,
    onApply,
    onUpdate,
    onUndo,
    onEdit,
    onToggleDefault,
    onDelete,
    onCreate,
  } = props;

  const isScrollable = savedViews.length > 6;

  return (
    <>
      <div
        className={classNames('rounded-md border', {
          'max-h-96 overflow-y-auto': isScrollable,
        })}
        style={{ borderColor: colors.$24 }}
      >
        {savedViews.map((view) => (
          <SavedViewRow
            key={view.id}
            view={view}
            isSaving={isSaving}
            isUndoVisible={viewBeforeUpdate?.id === view.id}
            onApply={() => onApply(view)}
            onUpdate={() => onUpdate(view)}
            onUndo={() => onUndo(view)}
            onEdit={() => onEdit(view)}
            onToggleDefault={() => onToggleDefault(view)}
            onDelete={() => onDelete(view)}
          />
        ))}
      </div>

      <div className="flex justify-end">
        <Button
          behavior="button"
          disabled={isSaving}
          disableWithoutIcon
          onClick={onCreate}
        >
          {t('new_view')}
        </Button>
      </div>
    </>
  );
}
