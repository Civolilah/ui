/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import classNames from 'classnames';
import { ReactNode } from 'react';
import { useColorScheme } from '$app/common/colors';
import { useAccentColor } from '$app/common/hooks/useAccentColor';

interface Props {
  isUser?: boolean;
  children: ReactNode;
}

export function Bubble({ isUser, children }: Props) {
  const colors = useColorScheme();
  const accentColor = useAccentColor();

  return (
    <div
      className={classNames(
        'w-fit max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-4 py-2.5 text-sm leading-6',
        isUser ? 'ml-auto rounded-br-md' : 'rounded-bl-md'
      )}
      style={
        isUser
          ? { backgroundColor: colors.$18, color: colors.$1 }
          : {
              backgroundColor: `color-mix(in srgb, ${accentColor} 10%, ${colors.$2})`,
              color: colors.$3,
            }
      }
    >
      {children}
    </div>
  );
}
