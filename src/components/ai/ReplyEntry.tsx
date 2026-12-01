/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { useAccentColor } from '$app/common/hooks/useAccentColor';
import { AiReply } from '$app/common/interfaces/ai';
import { Bubble } from './Bubble';
import { Suggestions } from './Suggestions';

interface Props {
  reply: AiReply;
  isLast: boolean;
}

const emphasize = (text: string) => {
  return text.split(/\*\*(.+?)\*\*/g).map((part, index) =>
    index % 2 ? (
      <strong key={index} className="font-semibold">
        {part}
      </strong>
    ) : (
      part
    )
  );
};

export function ReplyEntry({ reply, isLast }: Props) {
  const accentColor = useAccentColor();

  return (
    <div className="space-y-2.5">
      <Bubble>
        <p>{emphasize(reply.text)}</p>

        {Boolean(reply.points?.length) && (
          <ul className="mt-2 space-y-1.5">
            {reply.points?.map((point, index) => (
              <li key={index} className="flex gap-2.5">
                <span
                  className="mt-[0.5625rem] h-1.5 w-1.5 shrink-0 rounded-full"
                  style={{ backgroundColor: accentColor }}
                />

                <span className="min-w-0">{emphasize(point)}</span>
              </li>
            ))}
          </ul>
        )}

        {reply.closing && <p className="mt-2">{emphasize(reply.closing)}</p>}
      </Bubble>

      {isLast && <Suggestions suggestions={reply.suggestions ?? []} />}
    </div>
  );
}
