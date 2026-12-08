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
import { LuChevronRight } from 'react-icons/lu';
import { useColorScheme } from '$app/common/colors';
import { useAccentColor } from '$app/common/hooks/useAccentColor';
import { AiAnswerRow } from '$app/common/interfaces/ai';
import { Icon } from '$app/components/icons/Icon';
import { useAiAssistant, useAiNavigation } from './common/hooks';

interface Props {
  row: AiAnswerRow;
}

export function AnswerRow({ row }: Props) {
  const colors = useColorScheme();
  const accentColor = useAccentColor();
  const { ask, isBusy } = useAiAssistant();
  const { visit } = useAiNavigation();

  const { label, detail, value, path, action, isTotal } = row;

  const act = () => {
    if (action?.prompt) {
      ask(action.prompt);
    } else if (path) {
      visit(path);
    }
  };

  return (
    <div className="px-4 py-2">
      <button
        type="button"
        disabled={!path}
        onClick={() => path && visit(path)}
        className={classNames(
          'group flex w-full items-center gap-2 text-left',
          {
            'font-semibold': isTotal,
          }
        )}
      >
        <span className="min-w-0 flex-1">
          <span
            className={classNames('block break-words', {
              'group-hover:underline': path,
            })}
          >
            {label}
          </span>

          {detail && (
            <span className="block text-xs" style={{ color: colors.$22 }}>
              {detail}
            </span>
          )}
        </span>

        {value && (
          <span className="max-w-[50%] break-words text-right">{value}</span>
        )}

        {path && (
          <Icon
            element={LuChevronRight}
            size={16}
            color={colors.$17}
            className="shrink-0"
          />
        )}
      </button>

      {action && (
        <button
          type="button"
          disabled={isBusy}
          onClick={act}
          className="mt-1 text-xs font-medium hover:underline disabled:opacity-50"
          style={{ color: accentColor }}
        >
          {action.label}
        </button>
      )}
    </div>
  );
}
