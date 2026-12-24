/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { Currency } from '$app/common/interfaces/currency';
import { useStaticsQuery } from '$app/common/queries/statics';

const defaultValue: Currency[] = [];

export function useCurrencies(): Currency[] {
  const { data: statics } = useStaticsQuery();

  return statics?.currencies ?? defaultValue;
}
