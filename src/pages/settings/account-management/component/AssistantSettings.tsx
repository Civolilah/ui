/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { useTranslation } from 'react-i18next';
import { useColorScheme } from '$app/common/colors';
import { useAdmin } from '$app/common/hooks/permissions/useHasPermission';
import { useCompanyChanges } from '$app/common/hooks/useCompanyChanges';
import { useCompanyName } from '$app/common/hooks/useLogo';
import { useIsAiOffered } from '$app/components/ai/common/hooks';
import Toggle from '$app/components/forms/Toggle';
import { useHandleCurrentCompanyChangeProperty } from '../../common/hooks/useHandleCurrentCompanyChange';

export function AssistantSettings() {
  const [t] = useTranslation();
  const colors = useColorScheme();

  const { isAdmin, isOwner } = useAdmin();
  const isOffered = useIsAiOffered();
  const companyName = useCompanyName();
  const companyChanges = useCompanyChanges();
  const handleChange = useHandleCurrentCompanyChangeProperty();

  if (!isOffered || (!isAdmin && !isOwner)) {
    return null;
  }

  return (
    <div
      className="flex items-start justify-between gap-6 p-4 border shadow-sm w-full rounded-md text-sm"
      style={{
        backgroundColor: colors.$1,
        borderColor: colors.$24,
        color: colors.$3,
      }}
    >
      <div>
        <div>{t('assistant_enable')}</div>

        <div className="mt-1 text-xs leading-5" style={{ color: colors.$22 }}>
          {t('assistant_optin_body').replaceAll(':company', companyName)}
        </div>
      </div>

      <Toggle
        checked={companyChanges?.settings.enable_ai_assistant}
        onValueChange={(value) =>
          handleChange('settings.enable_ai_assistant', value)
        }
      />
    </div>
  );
}
