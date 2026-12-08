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
import { useColorScheme } from '$app/common/colors';
import { AiRow } from '$app/common/interfaces/ai';
import { useAiNavigation } from './common/hooks';

interface Props {
  row: AiRow;
}

export function RecordRow({ row }: Props) {
  const colors = useColorScheme();
  const { visit, urlOf } = useAiNavigation();

  return (
    <button
      type="button"
      disabled={!row.type}
      onClick={() => row.type && visit(urlOf(row.type, row.id))}
      className={classNames(
        'flex w-full items-start justify-between gap-4 px-4 py-2.5 text-left',
        colors.$0 === 'dark'
          ? 'enabled:hover:bg-white/5'
          : 'enabled:hover:bg-black/5'
      )}
    >
      <span className="min-w-0">
        <span className="block truncate font-medium">
          {[row.label, row.title].filter(Boolean).join(' · ')}
        </span>

        {row.detail && (
          <span
            className={classNames('block truncate text-xs', {
              'text-red-500': row.isLate,
            })}
            style={row.isLate ? undefined : { color: colors.$22 }}
          >
            {row.detail}
          </span>
        )}
      </span>

      <span className="shrink-0">{row.amount}</span>
    </button>
  );
}
