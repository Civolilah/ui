/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { LuAlertTriangle, LuCheck } from 'react-icons/lu';
import { useColorScheme } from '$app/common/colors';
import { Icon } from '$app/components/icons/Icon';
import { Spinner } from '$app/components/Spinner';
import { AiEntry, useAiAssistant } from './common/hooks';
import { PlanSummary } from './PlanSummary';
import { QuestionEntry } from './QuestionEntry';
import { ResultCard } from './ResultCard';

interface Props {
  entry: AiEntry;
  isActive: boolean;
  isLast: boolean;
}

export function ChatEntry({ entry, isActive, isLast }: Props) {
  const colors = useColorScheme();
  const { isBusy } = useAiAssistant();

  if (entry.type === 'message') {
    return (
      <div
        className="ml-auto max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-4 py-2.5 text-sm"
        style={{ backgroundColor: colors.$15 }}
      >
        {entry.text}
      </div>
    );
  }

  if (entry.type === 'reply') {
    return (
      <p className="max-w-[90%] whitespace-pre-wrap break-words text-sm leading-6">
        {entry.text}
      </p>
    );
  }

  if (entry.type === 'status') {
    return (
      <div
        className="flex items-center gap-2 text-sm"
        style={{ color: colors.$22 }}
      >
        {isBusy && isLast ? (
          <Spinner />
        ) : (
          <Icon element={LuCheck} size={16} color={colors.$22} />
        )}

        <span>{entry.label}</span>
      </div>
    );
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
    <div className="flex items-start gap-2 text-sm text-red-500">
      <Icon element={LuAlertTriangle} size={16} color="#ef4444" />

      <span>{entry.message}</span>
    </div>
  );
}
