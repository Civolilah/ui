/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { SavedView } from '$app/common/interfaces/saved-view';
import { Button, InputField } from '$app/components/forms';
import { SavedViewIconPicker } from './SavedViewIconPicker';

interface Props {
  view: SavedView | undefined;
  isSaving: boolean;
  onSave: (name: string, icon: string | undefined) => void;
  onCancel: () => void;
}

export function SavedViewForm(props: Props) {
  const [t] = useTranslation();

  const { view, isSaving, onSave, onCancel } = props;

  const [name, setName] = useState<string>(view?.name ?? '');
  const [icon, setIcon] = useState<string | undefined>(view?.icon);

  const trimmedName = name.trim();
  const isSaveDisabled = isSaving || !trimmedName;

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (isSaveDisabled) {
      return;
    }

    onSave(trimmedName, icon);
  };

  return (
    <form className="flex flex-col gap-y-5" onSubmit={handleSubmit}>
      <InputField
        id="saved_view_name"
        type="text"
        autoComplete="off"
        autoFocus
        label={t('name')}
        value={name}
        onValueChange={setName}
        debounceTimeout={0}
        changeOverride
      />

      <SavedViewIconPicker value={icon} onChange={setIcon} />

      <div className="flex justify-end space-x-2">
        <Button
          behavior="button"
          type="secondary"
          disabled={isSaving}
          disableWithoutIcon
          onClick={onCancel}
        >
          {t('cancel')}
        </Button>

        <Button behavior="submit" disabled={isSaveDisabled} disableWithoutIcon>
          {t('save')}
        </Button>
      </div>
    </form>
  );
}
