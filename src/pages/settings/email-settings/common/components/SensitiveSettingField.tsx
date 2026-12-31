/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { AxiosError } from 'axios';
import { useState } from 'react';
import { endpoint } from '$app/common/helpers';
import { request } from '$app/common/helpers/request';
import { toast } from '$app/common/helpers/toast/toast';
import { useCurrentCompany } from '$app/common/hooks/useCurrentCompany';
import { useCurrentSettingsLevel } from '$app/common/hooks/useCurrentSettingsLevel';
import { useOnWrongPasswordEnter } from '$app/common/hooks/useOnWrongPasswordEnter';
import { Company } from '$app/common/interfaces/company.interface';
import { GenericSingleResourceResponse } from '$app/common/interfaces/generic-api-response';
import { InputField } from '$app/components/forms';
import { PasswordConfirmation } from '$app/components/PasswordConfirmation';

type SensitiveSetting =
  | 'postmark_secret'
  | 'mailgun_secret'
  | 'brevo_secret'
  | 'ses_access_key'
  | 'ses_secret_key';

interface Props {
  propertyKey: SensitiveSetting;
  value: string;
  onValueChange: (value: string) => unknown;
  disabled?: boolean;
  errorMessage?: string | string[];
}

const isPlaceholder = (value: string) => {
  return /^\*+$/.test(value);
};

export function SensitiveSettingField(props: Props) {
  const { propertyKey, value, onValueChange, disabled, errorMessage } = props;

  const company = useCurrentCompany();
  const onWrongPasswordEnter = useOnWrongPasswordEnter();
  const { isCompanySettingsActive } = useCurrentSettingsLevel();

  const [isVisible, setIsVisible] = useState<boolean>(false);
  const [isFormBusy, setIsFormBusy] = useState<boolean>(false);
  const [revealedValue, setRevealedValue] = useState<string>();
  const [isPasswordConfirmModalOpen, setIsPasswordConfirmModalOpen] =
    useState<boolean>(false);

  const currentValue = isPlaceholder(value) ? (revealedValue ?? value) : value;
  const isMasked = !isVisible || isPlaceholder(currentValue);

  const handleReveal = (password: string, isPasswordRequired: boolean) => {
    if (isFormBusy) {
      return;
    }

    toast.processing();
    setIsFormBusy(true);

    request(
      'POST',
      endpoint('/api/v1/companies/:id/reveal_settings', { id: company.id }),
      {},
      { headers: { 'X-Api-Password': password } }
    )
      .then((response: GenericSingleResourceResponse<Company>) => {
        toast.dismiss();

        setRevealedValue(response.data.data.settings[propertyKey]);
        setIsVisible(true);
      })
      .catch((error: AxiosError) => {
        if (error.response?.status === 412) {
          onWrongPasswordEnter(isPasswordRequired);
          setIsPasswordConfirmModalOpen(true);
        }
      })
      .finally(() => setIsFormBusy(false));
  };

  const handleMaskedChange = (masked: boolean) => {
    if (masked) {
      setIsVisible(false);
      setRevealedValue(undefined);

      return;
    }

    if (isPlaceholder(value) && isCompanySettingsActive) {
      setIsPasswordConfirmModalOpen(true);

      return;
    }

    setIsVisible(true);
  };

  const handleValueChange = (newValue: string) => {
    if (newValue === currentValue || isPlaceholder(newValue)) {
      return;
    }

    setIsVisible(!isMasked);
    setRevealedValue(undefined);

    onValueChange(
      isPlaceholder(currentValue) ? newValue.replaceAll('*', '') : newValue
    );
  };

  return (
    <>
      <InputField
        type="password"
        value={currentValue}
        onValueChange={handleValueChange}
        masked={isMasked}
        onMaskedChange={handleMaskedChange}
        disabled={disabled || isFormBusy}
        errorMessage={errorMessage}
        style={{ paddingRight: '2.5rem' }}
      />

      <PasswordConfirmation
        show={isPasswordConfirmModalOpen}
        onClose={setIsPasswordConfirmModalOpen}
        onSave={handleReveal}
      />
    </>
  );
}
