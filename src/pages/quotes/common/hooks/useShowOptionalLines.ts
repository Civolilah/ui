/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { useCurrentCompany } from '$app/common/hooks/useCurrentCompany';
import { Client } from '$app/common/interfaces/client';
import { useGroupSettingsQuery } from '$app/common/queries/group-settings';

export function useShowOptionalLines(client: Client | undefined) {
  const company = useCurrentCompany();

  const { data: groupSettings } = useGroupSettingsQuery({ perPage: 1000 });

  if (client?.group_settings_id && !client.group_settings && !groupSettings) {
    return false;
  }

  const group =
    client?.group_settings ??
    groupSettings?.find(({ id }) => id === client?.group_settings_id);

  return Boolean(
    client?.settings?.show_is_optional_in_quotes ??
      group?.settings?.show_is_optional_in_quotes ??
      company?.settings?.show_is_optional_in_quotes
  );
}
