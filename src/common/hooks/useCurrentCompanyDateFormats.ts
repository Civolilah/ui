/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { DateFormat } from '$app/common/interfaces/date-format';
import { useStaticsQuery } from '$app/common/queries/statics';
import { useCurrentCompany } from './useCurrentCompany';

export function useCurrentCompanyDateFormats() {
  const company = useCurrentCompany();

  const { data: statics } = useStaticsQuery();

  const result = statics?.date_formats?.find(
    (format: DateFormat) =>
      format.id === (company?.settings?.date_format_id ?? '0')
  );

  return {
    dateFormatId: result?.id ?? '0',
    dateFormat: result?.format_moment ?? 'DD/MMM/YYYY',
  };
}
