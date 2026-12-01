/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { CSSProperties } from 'react';
import { LuSparkles } from 'react-icons/lu';
import { useColorScheme } from '$app/common/colors';
import { useAccentColor } from '$app/common/hooks/useAccentColor';
import { Icon } from '$app/components/icons/Icon';

interface Props {
  label: string;
}

export function Thinking({ label }: Props) {
  const colors = useColorScheme();
  const accentColor = useAccentColor();

  return (
    <div
      role="status"
      className="flex w-fit items-center gap-2.5 rounded-2xl rounded-bl-md px-4 py-2.5 text-sm leading-6 motion-safe:animate-ai-enter"
      style={{
        backgroundColor: `color-mix(in srgb, ${accentColor} 10%, ${colors.$2})`,
      }}
    >
      <Icon
        element={LuSparkles}
        size={16}
        color={accentColor}
        className="shrink-0 motion-safe:animate-ai-twinkle"
      />

      <span
        key={label}
        className="font-medium motion-safe:animate-ai-shimmer"
        style={
          { color: colors.$3, '--ai-shimmer': accentColor } as CSSProperties
        }
      >
        {label}
      </span>
    </div>
  );
}
