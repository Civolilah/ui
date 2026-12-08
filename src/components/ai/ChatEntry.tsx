/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { AiEntry } from '$app/common/interfaces/ai';
import { AnswerCard } from './AnswerCard';
import { Bubble } from './Bubble';
import { ChangeCard } from './ChangeCard';
import { ReceiptCard } from './ReceiptCard';
import { ReplyEntry } from './ReplyEntry';

interface Props {
  entry: AiEntry;
}

export function ChatEntry({ entry }: Props) {
  if (entry.type === 'message') {
    return <Bubble isUser>{entry.text}</Bubble>;
  }

  if (entry.type === 'reply') {
    return <ReplyEntry text={entry.text} />;
  }

  if (entry.type === 'answer') {
    return <AnswerCard answer={entry} />;
  }

  if (entry.type === 'receipt') {
    return <ReceiptCard receipt={entry} />;
  }

  return <ChangeCard change={entry} />;
}
