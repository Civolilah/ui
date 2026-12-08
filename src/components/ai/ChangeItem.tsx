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
import { AiItem } from '$app/common/interfaces/ai';

interface Props {
  item: AiItem;
}

export function ChangeItem({ item }: Props) {
  const colors = useColorScheme();

  return (
    <div
      className={classNames(
        'flex items-start justify-between gap-4 px-4 py-2',
        {
          'opacity-60': item.skipped,
        }
      )}
    >
      <div className="min-w-0">
        <div
          className={classNames('break-words', {
            'line-through': item.skipped,
          })}
        >
          {item.label}
        </div>

        {(item.skipped || item.detail) && (
          <div className="break-words text-xs" style={{ color: colors.$22 }}>
            {item.skipped ?? item.detail}
          </div>
        )}

        {item.warning && (
          <div className="text-xs text-amber-600">{item.warning}</div>
        )}
      </div>

      {!item.skipped && <span className="shrink-0">{item.value}</span>}
    </div>
  );
}
