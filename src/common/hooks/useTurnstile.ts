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
import { useUnmount } from 'react-use';
import { isHosted } from '../helpers';

interface PendingToken {
  resolve: (token?: string) => void;
  reject: (error: Error) => void;
}

export class TurnstileClosedError extends Error {
  constructor() {
    super('Turnstile was closed before it returned a token');
    this.name = 'TurnstileClosedError';
  }
}

export function useTurnstile() {
  const pendingTokenRef = useRef<PendingToken>();

  const [isTurnstileVisible, setIsTurnstileVisible] = useState<boolean>(false);

  const isTurnstileEnabled =
    isHosted() && Boolean(import.meta.env.VITE_CLOUDFLARE_SITE_ID);

  const getToken = async () => {
    if (!isTurnstileEnabled) {
      return undefined;
    }

    closeTurnstile();
    setIsTurnstileVisible(true);

    return new Promise<string | undefined>((resolve, reject) => {
      pendingTokenRef.current = { resolve, reject };
    });
  };

  const handleTurnstileToken = (token?: string) => {
    setIsTurnstileVisible(false);
    pendingTokenRef.current?.resolve(token);
    pendingTokenRef.current = undefined;
  };

  const closeTurnstile = () => {
    setIsTurnstileVisible(false);
    pendingTokenRef.current?.reject(new TurnstileClosedError());
    pendingTokenRef.current = undefined;
  };

  useUnmount(closeTurnstile);

  return {
    getToken,
    isTurnstileVisible,
    handleTurnstileToken,
    closeTurnstile,
  };
}
