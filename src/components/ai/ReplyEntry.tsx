/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { Bubble } from './Bubble';
import { lists } from './common/results';
import { Markup } from './Markup';
import { ResultList } from './ResultList';

interface Props {
  text: string;
}

const LIST = /\[\[results:([^\]|]+)[^\]]*\]\]/;
const UNFINISHED_TOKEN = /\[\[?[^\]]*\]?$/;

const withoutUnfinished = (text: string) => {
  const start = text.lastIndexOf('[[');

  return start > text.lastIndexOf(']]') || text.endsWith('[')
    ? text.replace(UNFINISHED_TOKEN, '')
    : text;
};

export function ReplyEntry({ text }: Props) {
  return (
    <div className="space-y-2.5">
      {withoutUnfinished(text)
        .split(LIST)
        .map((part, index) => {
          if (index % 2) {
            return <ResultList key={index} list={lists.get(part)} />;
          }

          return part.trim() ? (
            <Bubble key={index}>
              <Markup text={part.trim()} />
            </Bubble>
          ) : null;
        })}
    </div>
  );
}
