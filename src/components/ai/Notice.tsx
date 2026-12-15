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
import { LuAlertTriangle } from 'react-icons/lu';
import { AiNotice } from '$app/common/interfaces/ai';
import { Icon } from '$app/components/icons/Icon';
import { Bubble } from './Bubble';
import { Chip } from './Chip';
import { newChat, resume, stopOtherAndSend } from './common/assistant';
import { useNoticeText } from './common/hooks';

interface Props {
  notice: AiNotice;
}

type Action = NonNullable<AiNotice['action']>;

const ACTIONS: Record<Action, { label: string; run: () => unknown }> = {
  retry: { label: 'try_again', run: resume },
  continue: { label: 'continue', run: resume },
  new_chat: { label: 'ai_new_chat', run: newChat },
  reload: { label: 'refresh', run: () => window.location.reload() },
  stop_and_send: { label: 'assistant_stop_and_send', run: stopOtherAndSend },
};

export function Notice({ notice }: Props) {
  const [t] = useTranslation();
  const text = useNoticeText(notice);

  const action = notice.action && ACTIONS[notice.action];

  return (
    <div className="space-y-2.5">
      <Bubble>
        <span className="flex items-start gap-2">
          <Icon
            element={LuAlertTriangle}
            size={16}
            color="#d97706"
            className="mt-1 shrink-0"
          />

          <span>{text}</span>
        </span>
      </Bubble>

      {action && <Chip onClick={action.run}>{t(action.label)}</Chip>}
    </div>
  );
}
