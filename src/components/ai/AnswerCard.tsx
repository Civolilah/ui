/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { groupBy } from 'lodash';
import { useColorScheme } from '$app/common/colors';
import { AiAnswer } from '$app/common/interfaces/ai';
import { AnswerRow } from './AnswerRow';
import { Panel } from './Panel';

interface Props {
  answer: AiAnswer;
}

export function AnswerCard({ answer }: Props) {
  const colors = useColorScheme();

  const { title, rows, note } = answer;

  return (
    <Panel>
      {title && <div className="px-4 pb-1 pt-3 font-medium">{title}</div>}

      {Object.entries(groupBy(rows, ({ group }) => group ?? '')).map(
        ([group, items]) => (
          <div key={group} className="py-1">
            {group && (
              <div
                className="px-4 pt-1 text-xs font-medium"
                style={{ color: colors.$22 }}
              >
                {group}
              </div>
            )}

            {items.map((row, index) => (
              <AnswerRow key={index} row={row} />
            ))}
          </div>
        )
      )}

      {note && (
        <div
          className="border-t px-4 py-2.5 text-xs leading-5"
          style={{ borderColor: colors.$24, color: colors.$22 }}
        >
          {note}
        </div>
      )}
    </Panel>
  );
}
