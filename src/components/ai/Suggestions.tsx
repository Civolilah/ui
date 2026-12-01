/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { LuSparkles } from 'react-icons/lu';
import { useAccentColor } from '$app/common/hooks/useAccentColor';
import { Icon } from '$app/components/icons/Icon';
import { Chip } from './Chip';
import { useAiAssistant } from './common/hooks';

interface Props {
  suggestions: string[];
}

export function Suggestions({ suggestions }: Props) {
  const accentColor = useAccentColor();
  const { send, isBusy } = useAiAssistant();

  if (!suggestions.length) {
    return null;
  }

  return (
    <div className="flex flex-col items-start gap-2">
      {suggestions.map((suggestion) => (
        <Chip
          key={suggestion}
          onClick={() => send(suggestion)}
          disabled={isBusy}
        >
          <Icon
            element={LuSparkles}
            size={14}
            color={accentColor}
            className="shrink-0"
          />

          <span>{suggestion}</span>
        </Chip>
      ))}
    </div>
  );
}
