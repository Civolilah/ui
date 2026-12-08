/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LuSparkles } from 'react-icons/lu';
import { useColorScheme } from '$app/common/colors';
import { useAccentColor } from '$app/common/hooks/useAccentColor';
import { Button } from '$app/components/forms';
import { Icon } from '$app/components/icons/Icon';
import { agree } from './common/assistant';
import { useAiAssistant } from './common/hooks';

export function Consent() {
  const [t] = useTranslation();
  const colors = useColorScheme();
  const accentColor = useAccentColor();
  const { close } = useAiAssistant();

  const [isSaving, setIsSaving] = useState(false);

  const allow = async () => {
    setIsSaving(true);

    await agree();

    setIsSaving(false);
  };

  return (
    <div className="my-auto space-y-4 px-2 text-sm leading-6">
      <div
        className="flex h-12 w-12 items-center justify-center rounded-full"
        style={{ backgroundColor: `${accentColor}1a` }}
      >
        <Icon element={LuSparkles} size={22} color={accentColor} />
      </div>

      <p className="text-lg font-medium">{t('assistant_consent_title')}</p>

      <p>{t('assistant_consent_body')}</p>

      <p>{t('assistant_consent_body_2')}</p>

      <p className="text-xs" style={{ color: colors.$22 }}>
        {t('assistant_consent_off_note')}
      </p>

      <div className="flex gap-2">
        <Button
          behavior="button"
          onClick={allow}
          disabled={isSaving}
          disableWithoutIcon
        >
          {t('assistant_consent_allow')}
        </Button>

        <Button type="secondary" behavior="button" onClick={close}>
          {t('assistant_not_now')}
        </Button>
      </div>
    </div>
  );
}
