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
import { LuSparkles } from 'react-icons/lu';
import { useColorScheme } from '$app/common/colors';
import { useAccentColor } from '$app/common/hooks/useAccentColor';
import { Icon } from '$app/components/icons/Icon';

export function Welcome() {
  const [t] = useTranslation();
  const colors = useColorScheme();
  const accentColor = useAccentColor();

  return (
    <div className="my-auto flex flex-col items-center px-6 text-center">
      <div
        className="flex h-12 w-12 items-center justify-center rounded-full"
        style={{ backgroundColor: `${accentColor}1a` }}
      >
        <Icon element={LuSparkles} size={22} color={accentColor} />
      </div>

      <p className="mt-4 text-lg font-medium">{t('ai_welcome')}</p>

      <p className="mt-1 text-sm leading-6" style={{ color: colors.$22 }}>
        {t('ai_welcome_help')}
      </p>
    </div>
  );
}
