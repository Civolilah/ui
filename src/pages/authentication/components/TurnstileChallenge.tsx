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
import { useState } from 'react';
import { ErrorMessage } from '$app/components/ErrorMessage';
import { TurnstileWidget } from './TurnstileWidget';

interface Props {
  visible: boolean;
  onToken: (token?: string) => void;
  errorMessage: string[] | undefined;
}

export function TurnstileChallenge(props: Props) {
  const { visible, onToken, errorMessage } = props;

  const [isInteractive, setIsInteractive] = useState<boolean>(false);

  const handleToken = (token?: string) => {
    setIsInteractive(false);
    onToken(token);
  };

  if (!visible) {
    return <ErrorMessage className="mt-4">{errorMessage}</ErrorMessage>;
  }

  return (
    <div
      className={classNames('flex justify-center', {
        '!mt-0': !isInteractive,
        'mt-4': isInteractive,
      })}
    >
      <TurnstileWidget
        onVerified={handleToken}
        onError={() => handleToken()}
        onInteractive={() => setIsInteractive(true)}
      />
    </div>
  );
}
