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
import { Dispatch, SetStateAction, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { endpoint } from '$app/common/helpers';
import { request } from '$app/common/helpers/request';
import { toast } from '$app/common/helpers/toast/toast';
import { useTurnstile } from '$app/common/hooks/useTurnstile';
import { ValidationBag } from '$app/common/interfaces/validation-bag';
import { Button, InputField } from '$app/components/forms';
import { Modal } from '$app/components/Modal';
import { VerificationInput } from '$app/components/VerificationInput';
import { TurnstileChallenge } from './TurnstileChallenge';

interface Props {
  visible: boolean;
  setVisible: Dispatch<SetStateAction<boolean>>;
}

export function Disable2faModal(props: Props) {
  const [t] = useTranslation();

  const { visible, setVisible } = props;

  const { getToken, isTurnstileVisible, handleTurnstileToken, closeTurnstile } =
    useTurnstile();

  const [email, setEmail] = useState<string>('');
  const [code, setCode] = useState<string>('');

  const [isSendCodeBusy, setIsSendCodeBusy] = useState<boolean>(false);
  const [isVerifyCodeBusy, setIsVerifyCodeBusy] = useState<boolean>(false);

  const [errors, setErrors] = useState<ValidationBag>();

  const [isCodeVerificationModalOpen, setIsCodeVerificationModalOpen] =
    useState<boolean>(false);

  const handleSendCode = async () => {
    setErrors(undefined);
    setIsSendCodeBusy(true);

    try {
      const turnstileToken = await getToken();

      toast.processing();

      const response = await request('POST', endpoint('/api/v1/sms_reset'), {
        email,
        'cf-turnstile': turnstileToken,
      });

      toast.success(response.data.message);

      setVisible(false);
      setIsCodeVerificationModalOpen(true);
    } catch (error) {
      const axiosError = error as AxiosError<ValidationBag>;

      if (axiosError.response?.status === 422) {
        setErrors(axiosError.response.data);
        toast.dismiss();
      }
    } finally {
      setIsSendCodeBusy(false);
    }
  };

  const handleCancelSendCode = () => {
    closeTurnstile();
    setErrors(undefined);
  };

  const handleConfirmCode = () => {
    toast.processing();

    setIsVerifyCodeBusy(true);

    request('POST', endpoint('/api/v1/sms_reset/confirm'), {
      email,
      code,
    })
      .then((response) => {
        toast.success(response.data.message);

        setCode('');
        setEmail('');
        setIsCodeVerificationModalOpen(false);
      })
      .finally(() => setIsVerifyCodeBusy(false));
  };

  return (
    <>
      <Modal
        title={t('disable_2fa')}
        visible={visible}
        onClose={() => {
          setVisible(false);
          setEmail('');
          handleCancelSendCode();
        }}
      >
        <div className="flex flex-col space-y-6">
          <InputField
            label={t('email')}
            value={email}
            onValueChange={(value) => {
              setEmail(value);
              errors && setErrors(undefined);
            }}
            errorMessage={errors?.errors.email}
          />

          <TurnstileChallenge
            visible={isTurnstileVisible}
            onToken={handleTurnstileToken}
            errorMessage={errors?.errors['cf-turnstile']}
          />

          <Button
            className="self-end"
            onClick={handleSendCode}
            disableWithoutIcon
            disabled={!email || isSendCodeBusy}
          >
            {t('send_code')}
          </Button>
        </div>
      </Modal>

      <Modal
        title={t('disable_two_factor')}
        visible={isCodeVerificationModalOpen}
        onClose={() => {
          setIsCodeVerificationModalOpen(false);
          setCode('');
          setEmail('');
          handleCancelSendCode();
        }}
      >
        <div className="flex flex-col space-y-7 items-center">
          <VerificationInput onComplete={setCode} />

          <TurnstileChallenge
            visible={isTurnstileVisible}
            onToken={handleTurnstileToken}
            errorMessage={errors?.errors['cf-turnstile']}
          />

          <div className="flex self-end space-x-5">
            <Button
              type="minimal"
              onClick={handleSendCode}
              disableWithoutIcon
              disabled={isSendCodeBusy || isVerifyCodeBusy}
            >
              {t('resend_code')}
            </Button>

            <Button
              onClick={handleConfirmCode}
              disableWithoutIcon
              disabled={isSendCodeBusy || isVerifyCodeBusy || code.length !== 6}
            >
              {t('verify')}
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
}
