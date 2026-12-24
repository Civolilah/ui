/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { Country } from '$app/common/interfaces/country';
import { useStaticsQuery } from '$app/common/queries/statics';

const defaultValue: Country[] = [];

export function useCountries(): Country[] {
  const { data: statics } = useStaticsQuery();

  return statics?.countries ?? defaultValue;
}
