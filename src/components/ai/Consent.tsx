/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import classNames from 'classnames';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LuSparkles } from 'react-icons/lu';
import { useColorScheme } from '$app/common/colors';
import { isHosted } from '$app/common/helpers';
import { useAccentColor } from '$app/common/hooks/useAccentColor';
import { Button } from '$app/components/forms';
import { Icon } from '$app/components/icons/Icon';
import { agree } from './common/assistant';
import { useAiAssistant } from './common/hooks';
import { Panel } from './Panel';

const FACTS = [
  ['assistant_fact_sent', 'assistant_fact_sent_body'],
  ['assistant_fact_deleted', 'assistant_consent_saved'],
  ['assistant_fact_approve', 'assistant_fact_approve_body'],
  ['assistant_fact_limit', 'assistant_fact_limit_body'],
  ['assistant_fact_off', 'assistant_fact_off_body'],
];

export function Consent() {
  const [t] = useTranslation();
  const colors = useColorScheme();
  const accentColor = useAccentColor();
  const { close } = useAiAssistant();

  const [isSaving, setIsSaving] = useState(false);

  const facts = FACTS.filter(([title]) => {
    return isHosted() || title !== 'assistant_fact_limit';
  });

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

      <div className="space-y-1">
        <p className="text-lg font-medium">{t('assistant_consent_heading')}</p>

        <p style={{ color: colors.$22 }}>{t('assistant_consent_ai')}</p>
      </div>

      <Panel>
        {facts.map(([title, body], index) => (
          <div
            key={title}
            className={classNames('flex gap-3 px-4 py-3.5', {
              'border-t': index > 0,
            })}
            style={{ borderColor: colors.$24 }}
          >
            <div
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-bold"
              style={{ backgroundColor: colors.$2 }}
            >
              {index + 1}
            </div>

            <div className="min-w-0 space-y-0.5">
              <p className="font-semibold">{t(title)}</p>

              <p style={{ color: colors.$22 }}>{t(body)}</p>
            </div>
          </div>
        ))}
      </Panel>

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
