/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { useAtomValue } from 'jotai';
import { activeSettingsAtom } from '$app/common/atoms/settings';
import { endpoint } from '$app/common/helpers';
import { request } from '$app/common/helpers/request';
import { useCurrentCompany } from '$app/common/hooks/useCurrentCompany';
import { useCurrentSettingsLevel } from '$app/common/hooks/useCurrentSettingsLevel';
import { Client } from '$app/common/interfaces/client';
import { Company } from '$app/common/interfaces/company.interface';
import { GenericSingleResourceResponse } from '$app/common/interfaces/generic-api-response';
import { GroupSettings } from '$app/common/interfaces/group-settings';

type SettingsResponse = GenericSingleResourceResponse<
  Company | GroupSettings | Client
>;

export function useRevealSettings() {
  const company = useCurrentCompany();
  const activeSettings = useAtomValue(activeSettingsAtom);

  const { isGroupSettingsActive, isClientSettingsActive } =
    useCurrentSettingsLevel();

  return (password: string): Promise<SettingsResponse> => {
    if (isGroupSettingsActive) {
      return request(
        'GET',
        endpoint('/api/v1/group_settings/:id', { id: activeSettings?.id })
      );
    }

    if (isClientSettingsActive) {
      return request(
        'GET',
        endpoint('/api/v1/clients/:id', { id: activeSettings?.id })
      );
    }

    return request(
      'POST',
      endpoint('/api/v1/companies/:id/reveal_settings', { id: company.id }),
      {},
      { headers: { 'X-Api-Password': password } }
    );
  };
}
