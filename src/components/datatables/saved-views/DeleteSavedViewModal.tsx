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
import { Button } from '$app/components/forms';
import { Modal } from '$app/components/Modal';

interface Props {
  name: string;
  onClose: () => void;
  onDelete: () => void;
}

export function DeleteSavedViewModal(props: Props) {
  const [t] = useTranslation();

  const { name, onClose, onDelete } = props;

  return (
    <Modal title={t('delete_view')} text={name} visible onClose={onClose}>
      <div className="flex flex-col space-y-6">
        <span className="font-medium text-sm">{t('confirm_delete_view')}</span>

        <Button behavior="button" onClick={onDelete}>
          {t('delete')}
        </Button>
      </div>
    </Modal>
  );
}
