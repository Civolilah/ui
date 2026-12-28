/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import Turnstile from 'react-turnstile';
import { useColorScheme } from '$app/common/colors';

const TurnstileComponent =
  (Turnstile as { default?: typeof Turnstile }).default ?? Turnstile;

interface Props {
  onVerified: (token: string) => void;
  onError?: () => void;
  onInteractive?: () => void;
}
export function TurnstileWidget(props: Props) {
  const { onVerified, onError, onInteractive } = props;

  const colors = useColorScheme();

  const siteKey = import.meta.env.VITE_CLOUDFLARE_SITE_ID;

  return (
    <TurnstileComponent
      appearance="interaction-only"
      theme={colors.$0 === 'dark' ? 'dark' : 'light'}
      sitekey={siteKey}
      onVerify={(token) => onVerified(token)}
      onError={onError}
      onUnsupported={onError}
      onBeforeInteractive={onInteractive}
    />
  );
}
