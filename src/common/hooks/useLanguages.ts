/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { Language } from '$app/common/interfaces/language';
import { useStaticsQuery } from '$app/common/queries/statics';

const defaultValue: Language[] = [];

export function useLanguages(): Language[] {
  const { data: statics } = useStaticsQuery();

  return statics?.languages ?? defaultValue;
}
