/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { useCallback } from 'react';
import { useCurrencies } from './useCurrencies';

interface Params {
  resolveBy?: 'code';
}
export function useResolveCurrency(params?: Params) {
  const currencies = useCurrencies();

  const { resolveBy } = params || {};

  return useCallback(
    (value: string | number) => {
      if (resolveBy === 'code') {
        return currencies.find((currency) => currency.code === value);
      }

      return currencies.find((currency) => currency.id == value);
    },
    [currencies, resolveBy]
  );
}
