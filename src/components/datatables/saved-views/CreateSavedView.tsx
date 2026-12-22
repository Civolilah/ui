/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { FormEvent, RefObject, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useColorScheme } from '$app/common/colors';
import { getSavedViewIcon } from '$app/common/constants/saved-view-icons';
import { Button, InputField } from '$app/components/forms';
import { Icon } from '$app/components/icons/Icon';
import { SavedViewActionButton } from './SavedViewActionButton';
import { SavedViewIconModal } from './SavedViewIconModal';

interface Props {
  nameInputRef: RefObject<HTMLInputElement>;
  isSaving: boolean;
  onSave: (
    name: string,
    icon: string | undefined,
    onSuccess: () => void
  ) => void;
}

export function CreateSavedView(props: Props) {
  const [t] = useTranslation();

  const colors = useColorScheme();

  const { nameInputRef, isSaving, onSave } = props;

  const [name, setName] = useState<string>('');
  const [icon, setIcon] = useState<string>();
  const [isIconModalVisible, setIsIconModalVisible] = useState<boolean>(false);

  const trimmedName = name.trim();
  const isSaveDisabled = isSaving || !trimmedName;

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (isSaveDisabled) {
      return;
    }

    onSave(trimmedName, icon, () => {
      setName('');
      setIcon(undefined);
    });
  };

  const handleSelectIcon = (selectedIcon: string | undefined) => {
    setIcon(selectedIcon);
    setIsIconModalVisible(false);
  };

  return (
    <>
      <form className="flex items-end gap-x-2" onSubmit={handleSubmit}>
        <SavedViewActionButton
          className="border h-[2.375rem] w-[2.375rem]"
          label={t('choose_icon')}
          disabled={isSaving}
          onClick={() => setIsIconModalVisible(true)}
        >
          <Icon element={getSavedViewIcon(icon)} color={colors.$3} />
        </SavedViewActionButton>

        <div className="flex-1">
          <InputField
            id="saved_view_name"
            type="text"
            autoComplete="off"
            innerRef={nameInputRef}
            label={t('view_name')}
            value={name}
            onValueChange={setName}
            debounceTimeout={0}
            changeOverride
          />
        </div>

        <Button behavior="submit" disabled={isSaveDisabled} disableWithoutIcon>
          {t('save_view')}
        </Button>
      </form>

      {isIconModalVisible && (
        <SavedViewIconModal
          currentIcon={icon}
          onClose={() => setIsIconModalVisible(false)}
          onSelect={handleSelectIcon}
        />
      )}
    </>
  );
}
