/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { FormEvent, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, InputField } from '$app/components/forms';
import { Modal } from '$app/components/Modal';

interface Props {
  currentName: string;
  onClose: () => void;
  onSave: (name: string) => void;
}

export function RenameSavedViewModal(props: Props) {
  const [t] = useTranslation();

  const { currentName, onClose, onSave } = props;

  const inputRef = useRef<HTMLInputElement>(null);

  const [name, setName] = useState<string>(currentName);

  const trimmedName = name.trim();

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!trimmedName) {
      return;
    }

    onSave(trimmedName);
  };

  return (
    <Modal
      title={t('rename')}
      visible
      onClose={onClose}
      initialFocusRef={inputRef}
    >
      <form className="flex flex-col space-y-4" onSubmit={handleSubmit}>
        <InputField
          id="renamed_saved_view_name"
          type="text"
          autoComplete="off"
          innerRef={inputRef}
          label={t('view_name')}
          value={name}
          onValueChange={setName}
          debounceTimeout={0}
          changeOverride
        />

        <div className="flex justify-end">
          <Button behavior="submit" disabled={!trimmedName} disableWithoutIcon>
            {t('save')}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
