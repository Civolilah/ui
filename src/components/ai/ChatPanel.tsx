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
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
  LuMaximize2,
  LuMinimize2,
  LuMoreVertical,
  LuPenSquare,
  LuSparkles,
  LuX,
} from 'react-icons/lu';
import { useColorScheme } from '$app/common/colors';
import { useAccentColor } from '$app/common/hooks/useAccentColor';
import { useReactSettings } from '$app/common/hooks/useReactSettings';
import { Dropdown } from '$app/components/dropdown/Dropdown';
import { DropdownElement } from '$app/components/dropdown/DropdownElement';
import { Icon } from '$app/components/icons/Icon';
import { ChatEntry } from './ChatEntry';
import { newChat, turnOff } from './common/assistant';
import { useAiAssistant, useHasAiConsent } from './common/hooks';
import { Composer } from './Composer';
import { Consent } from './Consent';
import { IconButton } from './IconButton';
import { Notice } from './Notice';
import { ReplyEntry } from './ReplyEntry';
import { Thinking } from './Thinking';
import { Welcome } from './Welcome';

interface Props {
  autoFocus: boolean;
}

export function ChatPanel({ autoFocus }: Props) {
  const [t] = useTranslation();
  const colors = useColorScheme();
  const accentColor = useAccentColor();
  const reactSettings = useReactSettings();
  const hasConsent = useHasAiConsent();
  const {
    entries,
    reply,
    activity,
    notice,
    isBusy,
    isExpanded,
    close,
    setIsExpanded,
  } = useAiAssistant();

  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [entries.length, reply, activity, notice]);

  useEffect(() => {
    return () => setIsExpanded(false);
  }, []);

  return (
    <div
      className={classNames(
        'fixed inset-y-0 right-0 z-10 flex flex-col border-l',
        isExpanded
          ? [
              'left-0',
              reactSettings.show_mini_sidebar ? 'md:left-16' : 'md:left-64',
            ]
          : 'w-full shadow-xl sm:w-[25rem] min-[1680px]:z-[5] min-[1680px]:shadow-none'
      )}
      style={{
        backgroundColor: colors.$1,
        borderColor: colors.$24,
        color: colors.$3,
      }}
    >
      <div
        className="flex h-16 shrink-0 items-center justify-between gap-2 border-b pl-4 pr-2"
        style={{ borderColor: colors.$24 }}
      >
        <div className="flex min-w-0 items-center gap-2">
          <Icon element={LuSparkles} size={18} color={accentColor} />

          <span className="truncate font-medium">{t('ai_assistant')}</span>
        </div>

        <div className="flex items-center">
          <IconButton
            icon={LuPenSquare}
            title={t('ai_new_chat')}
            onClick={newChat}
            disabled={isBusy || !entries.length}
          />

          <IconButton
            icon={isExpanded ? LuMinimize2 : LuMaximize2}
            title={t(isExpanded ? 'ai_exit_full_screen' : 'ai_full_screen')}
            onClick={() => setIsExpanded(!isExpanded)}
            className="max-sm:hidden"
          />

          {hasConsent && (
            <Dropdown
              customLabel={
                <IconButton
                  icon={LuMoreVertical}
                  title={t('more_actions')}
                  disabled={isBusy}
                />
              }
            >
              <DropdownElement onClick={turnOff}>
                {t('assistant_turn_off_me')}
              </DropdownElement>
            </Dropdown>
          )}

          <IconButton icon={LuX} title={t('close')} onClick={close} />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto">
        <div
          className={classNames(
            'mx-auto flex min-h-full flex-col gap-4 px-4 py-5',
            { 'max-w-3xl': isExpanded }
          )}
        >
          {!hasConsent && <Consent />}

          {hasConsent && !entries.length && <Welcome />}

          {hasConsent &&
            entries.map((entry, index) => (
              <div
                key={entry.id}
                className={classNames({
                  'motion-safe:animate-ai-enter': index === entries.length - 1,
                })}
              >
                <ChatEntry entry={entry} />
              </div>
            ))}

          {reply && <ReplyEntry text={reply} />}

          {activity && !reply && <Thinking label={activity} />}

          {hasConsent && notice && <Notice notice={notice} />}

          <div ref={endRef} />
        </div>
      </div>

      <div
        className={classNames('mx-auto w-full px-4 pb-4', {
          'max-w-3xl': isExpanded,
        })}
      >
        {hasConsent && (
          <>
            <Composer autoFocus={autoFocus} />

            <p
              className="mt-2 text-center text-xs"
              style={{ color: colors.$17 }}
            >
              {t('assistant_disclaimer')}
            </p>
          </>
        )}
      </div>
    </div>
  );
}
