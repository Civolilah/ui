/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { LuAlertTriangle } from 'react-icons/lu';
import { Icon } from '$app/components/icons/Icon';
import { Bubble } from './Bubble';
import { AiEntry } from './common/hooks';
import { PlanSummary } from './PlanSummary';
import { QuestionEntry } from './QuestionEntry';
import { ReplyEntry } from './ReplyEntry';
import { ResultCard } from './ResultCard';

interface Props {
  entry: AiEntry;
  isActive: boolean;
  isLast: boolean;
}

export function ChatEntry({ entry, isActive, isLast }: Props) {
  if (entry.type === 'message') {
    return <Bubble isUser>{entry.text}</Bubble>;
  }

  if (entry.type === 'reply') {
    return <ReplyEntry reply={entry} isLast={isLast} />;
  }

  if (entry.type === 'question') {
    return <QuestionEntry question={entry} isActive={isActive} />;
  }

  if (entry.type === 'plan') {
    return <PlanSummary plan={entry} isActive={isActive} />;
  }

  if (entry.type === 'result') {
    return <ResultCard result={entry} />;
  }

  return (
    <Bubble>
      <span className="flex items-start gap-2">
        <Icon
          element={LuAlertTriangle}
          size={16}
          color="#ef4444"
          className="mt-1 shrink-0"
        />

        <span>{entry.message}</span>
      </span>
    </Bubble>
  );
}
