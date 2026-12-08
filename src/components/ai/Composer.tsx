/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { atom, useAtom } from 'jotai';
import React, { useEffect, useLayoutEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
  LuArrowUp,
  LuMessageSquare,
  LuSparkles,
  LuSquare,
} from 'react-icons/lu';
import { useColorScheme } from '$app/common/colors';
import {
  eventMatchesBinding,
  formatBinding,
} from '$app/common/helpers/keyboard-shortcuts';
import { useAccentColor } from '$app/common/hooks/useAccentColor';
import { getHeldKeys } from '$app/common/hooks/useHeldKeys';
import { isShortcutRecordingActive } from '$app/common/hooks/useShortcutRecorder';
import { Icon } from '$app/components/icons/Icon';
import { stop } from './common/assistant';
import { useAiAssistant } from './common/hooks';
import { IconButton } from './IconButton';

interface Props {
  autoFocus?: boolean;
}

const draftAtom = atom('');

export function Composer({ autoFocus }: Props) {
  const [t] = useTranslation();
  const colors = useColorScheme();
  const accentColor = useAccentColor();
  const { ask, open, activity, isBusy, isOpen, isExpanded, entries } =
    useAiAssistant();

  const [text, setText] = useAtom(draftAtom);

  const inputRef = useRef<HTMLTextAreaElement>(null);

  const canSend = Boolean(text.trim()) && !isBusy;

  useEffect(() => {
    const focus = (event: KeyboardEvent) => {
      if (
        !event.defaultPrevented &&
        !isShortcutRecordingActive() &&
        eventMatchesBinding(event, 'mod+k', getHeldKeys())
      ) {
        event.preventDefault();
        inputRef.current?.focus();
      }
    };

    window.addEventListener('keydown', focus);

    return () => window.removeEventListener('keydown', focus);
  }, []);

  useLayoutEffect(() => {
    if (inputRef.current) {
      inputRef.current.style.height = 'auto';
      inputRef.current.style.height = `${inputRef.current.scrollHeight}px`;
    }
  }, [text, isExpanded]);

  const submit = () => {
    if (canSend && ask(text.trim())) {
      setText('');
    }
  };

  const submitOnEnter = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (
      event.key === 'Enter' &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing &&
      event.keyCode !== 229
    ) {
      event.preventDefault();
      submit();
    }
  };

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
      className="flex items-end gap-2 rounded-[1.75rem] border py-2 pl-4 pr-2 shadow-lg"
      style={{ backgroundColor: colors.$1, borderColor: colors.$24 }}
    >
      {!isOpen && (
        <div className="flex h-10 items-center">
          <Icon element={LuSparkles} size={20} color={accentColor} />
        </div>
      )}

      <textarea
        ref={inputRef}
        rows={1}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={submitOnEnter}
        placeholder={t('assistant_hint_ask_or_do') ?? ''}
        autoFocus={autoFocus}
        className="max-h-40 min-h-[2.5rem] flex-1 resize-none overflow-y-auto border-0 bg-transparent px-1 py-2 text-base leading-6 focus:outline-none focus:ring-0"
        style={{ color: colors.$3 }}
      />

      {!isOpen && !text && (
        <div
          className="flex h-10 items-center gap-1 max-sm:hidden"
          style={{ color: colors.$17 }}
        >
          {formatBinding('mod+k')
            .split(' + ')
            .map((key) => (
              <kbd
                key={key}
                className="rounded border px-1.5 font-sans text-xs"
                style={{ borderColor: colors.$24 }}
              >
                {key}
              </kbd>
            ))}
        </div>
      )}

      {!isOpen && entries.length > 0 && (
        <IconButton
          icon={LuMessageSquare}
          title={t('ai_open_chat')}
          onClick={open}
          className="h-10 w-10"
        />
      )}

      {activity ? (
        <button
          type="button"
          title={t('assistant_stop') ?? ''}
          aria-label={t('assistant_stop') ?? ''}
          onClick={stop}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
          style={{ backgroundColor: colors.$18 }}
        >
          <Icon element={LuSquare} size={16} color={colors.$1} />
        </button>
      ) : (
        <button
          type="submit"
          title={t('send') ?? ''}
          aria-label={t('send') ?? ''}
          disabled={!canSend}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-opacity disabled:cursor-not-allowed disabled:opacity-30"
          style={{ backgroundColor: colors.$18 }}
        >
          <Icon element={LuArrowUp} size={20} color={colors.$1} />
        </button>
      )}
    </form>
  );
}
