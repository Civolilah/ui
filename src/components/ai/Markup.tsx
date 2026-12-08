/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { t } from 'i18next';
import { useAccentColor } from '$app/common/hooks/useAccentColor';
import { AiRecordType } from '$app/common/interfaces/ai';
import { formatDate, money } from './common/context';
import { labels, RECORDS } from './common/records';
import { RecordLink } from './RecordLink';

interface Props {
  text: string;
}

const TOKEN = /(\[\[[^\]]+\]\]|\*\*[^*]+\*\*|`[^`]+`)/g;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

const renderToken = (token: string, key: number) => {
  const [name, label] = token.slice(2, -2).split('|');
  const [type, value = ''] = name.split(':');

  if (type in RECORDS) {
    return (
      <RecordLink
        key={key}
        type={type as AiRecordType}
        id={value}
        label={labels.get(name) ?? label ?? t(type)}
      />
    );
  }

  if (type === 'money' && Number.isFinite(Number(value))) {
    return money(Number(value), label);
  }

  return type === 'date' && DATE.test(value) ? formatDate(value) : '';
};

const renderPart = (part: string, index: number) => {
  if (part.startsWith('[[')) {
    return renderToken(part, index);
  }

  if (part.startsWith('**') && part.length > 4) {
    return (
      <strong key={index} className="font-semibold">
        {part.slice(2, -2)}
      </strong>
    );
  }

  return part.startsWith('`') && part.length > 2 ? part.slice(1, -1) : part;
};

export function Markup({ text }: Props) {
  const accentColor = useAccentColor();

  return (
    <>
      {text.split('\n').map((line, index) => {
        const isPoint = /^[-*] /.test(line);
        const content = (isPoint ? line.slice(2) : line)
          .split(TOKEN)
          .map(renderPart);

        return isPoint ? (
          <div key={index} className="flex gap-2.5 py-0.5">
            <span
              className="mt-[0.5625rem] h-1.5 w-1.5 shrink-0 rounded-full"
              style={{ backgroundColor: accentColor }}
            />

            <span className="min-w-0">{content}</span>
          </div>
        ) : (
          <p key={index} className="min-h-[0.5rem]">
            {content}
          </p>
        );
      })}
    </>
  );
}
