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
import { useColorScheme } from '$app/common/colors';
import { trans } from '$app/common/helpers';
import { useAccentColor } from '$app/common/hooks/useAccentColor';
import { AiList } from '$app/common/interfaces/ai';
import { Panel } from './Panel';
import { RecordRow } from './RecordRow';

interface Props {
  list?: AiList;
}

const SHOWN_ROWS = 5;

export function ResultList({ list }: Props) {
  const [t] = useTranslation();
  const colors = useColorScheme();
  const accentColor = useAccentColor();

  const [isWhole, setIsWhole] = useState(false);

  if (!list?.rows.length) {
    return null;
  }

  const { rows, total, totals } = list;
  const canExpand = !isWhole && rows.length > SHOWN_ROWS;

  return (
    <Panel>
      <div className="py-1">
        {rows.slice(0, isWhole ? rows.length : SHOWN_ROWS).map((row) => (
          <RecordRow key={row.id} row={row} />
        ))}
      </div>

      {(canExpand || rows.length < total || totals.length > 0) && (
        <div
          className="flex items-center justify-between gap-4 border-t px-4 py-2.5"
          style={{ borderColor: colors.$24 }}
        >
          {canExpand ? (
            <button
              type="button"
              onClick={() => setIsWhole(true)}
              className="font-medium hover:underline"
              style={{ color: accentColor }}
            >
              {trans('assistant_show_all', { count: rows.length })}
            </button>
          ) : (
            <span style={{ color: colors.$22 }}>
              {rows.length < total
                ? trans('assistant_showing', { shown: rows.length, total })
                : t('total')}
            </span>
          )}

          <span className="text-right font-semibold">{totals.join(', ')}</span>
        </div>
      )}
    </Panel>
  );
}
