/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { useRef, useState } from 'react';
import { isHosted } from '../helpers';

type ResolveToken = (token?: string) => void;

export function useTurnstile() {
  const resolveTokenRef = useRef<ResolveToken>();

  const [isTurnstileVisible, setIsTurnstileVisible] = useState<boolean>(false);

  const isTurnstileEnabled =
    isHosted() && Boolean(import.meta.env.VITE_CLOUDFLARE_SITE_ID);

  const getToken = async () => {
    if (!isTurnstileEnabled) {
      return undefined;
    }

    setIsTurnstileVisible(true);

    return new Promise<string | undefined>((resolve) => {
      resolveTokenRef.current = resolve;
    });
  };

  const handleTurnstileToken = (token?: string) => {
    setIsTurnstileVisible(false);
    resolveTokenRef.current?.(token);
  };

  const closeTurnstile = () => {
    setIsTurnstileVisible(false);
  };

  return {
    getToken,
    isTurnstileVisible,
    handleTurnstileToken,
    closeTurnstile,
  };
}
