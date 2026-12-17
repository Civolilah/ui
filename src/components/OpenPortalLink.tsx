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
import { useAccentColor } from '$app/common/hooks/useAccentColor';
import { PortalTarget, useOpenPortal } from '$app/common/hooks/useOpenPortal';
import { ExternalLink } from './icons/ExternalLink';

interface Props {
  target: PortalTarget;
  children: ReactNode;
  className?: string;
  withExternalIcon?: boolean;
}

export function OpenPortalLink(props: Props) {
  const { target, children, className, withExternalIcon } = props;

  const accentColor = useAccentColor();
  const openPortal = useOpenPortal();

  return (
    <div className={classNames('flex space-x-2 items-center', className)}>
      {withExternalIcon && (
        <div>
          <ExternalLink size="1rem" color={accentColor} />
        </div>
      )}

      <button
        type="button"
        className="text-center text-sm hover:underline"
        style={{ color: accentColor }}
        onClick={() => openPortal(target)}
      >
        {children}
      </button>
    </div>
  );
}
