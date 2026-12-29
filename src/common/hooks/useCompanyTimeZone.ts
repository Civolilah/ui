/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { useStaticsQuery } from '$app/common/queries/statics';
import { Timezone } from '../interfaces/statics';
import { useCurrentCompany } from './useCurrentCompany';

export function useCompanyTimeZone() {
  const company = useCurrentCompany();

  const { data: statics } = useStaticsQuery();

  const result = statics?.timezones?.find(
    (currentTimezone: Timezone) =>
      currentTimezone.id === (company?.settings?.timezone_id ?? '1')
  );

  return {
    timeZoneId: result?.id ?? '1',
    timeZone: result?.name ?? 'America/Tijuana',
  };
}
