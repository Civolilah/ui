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

interface Props {
  onClick: () => unknown;
  disabled?: boolean;
  children: ReactNode;
}

export function Chip({ onClick, disabled, children }: Props) {
  const colors = useColorScheme();

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={classNames(
        'flex items-center gap-1.5 rounded-2xl border px-3 py-1.5 text-left text-sm disabled:cursor-not-allowed disabled:opacity-50',
        colors.$0 === 'dark' ? 'hover:bg-white/10' : 'hover:bg-black/5'
      )}
      style={{ borderColor: colors.$24, color: colors.$3 }}
    >
      {children}
    </button>
  );
}
