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
import { IconType } from 'react-icons';
import { useColorScheme } from '$app/common/colors';
import { Icon } from '$app/components/icons/Icon';

interface Props {
  icon: IconType;
  title: string;
  onClick?: () => unknown;
  disabled?: boolean;
  className?: string;
}

export function IconButton({
  icon,
  title,
  onClick,
  disabled,
  className,
}: Props) {
  const colors = useColorScheme();

  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      onClick={onClick}
      disabled={disabled}
      className={classNames(
        'flex h-9 w-9 shrink-0 items-center justify-center rounded-full disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent',
        colors.$0 === 'dark' ? 'hover:bg-white/10' : 'hover:bg-black/5',
        className
      )}
    >
      <Icon element={icon} size={18} color={colors.$16} />
    </button>
  );
}
