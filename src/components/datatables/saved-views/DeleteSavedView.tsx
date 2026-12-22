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
import { SavedView } from '$app/common/interfaces/saved-view';
import { Button } from '$app/components/forms';
import { SavedViewLabel } from './SavedViewLabel';

interface Props {
  view: SavedView;
  onDelete: () => void;
  onCancel: () => void;
}

export function DeleteSavedView(props: Props) {
  const [t] = useTranslation();

  const { view, onDelete, onCancel } = props;

  return (
    <>
      <SavedViewLabel name={view.name} icon={view.icon} />

      <span>{t('confirm_delete_view')}</span>

      <div className="flex justify-end space-x-2">
        <Button behavior="button" type="secondary" onClick={onCancel}>
          {t('cancel')}
        </Button>

        <Button behavior="button" onClick={onDelete}>
          {t('delete')}
        </Button>
      </div>
    </>
  );
}
