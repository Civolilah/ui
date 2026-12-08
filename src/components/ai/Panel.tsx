/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { ReactNode } from 'react';
import { useColorScheme } from '$app/common/colors';

interface Props {
  children: ReactNode;
}

export function Panel({ children }: Props) {
  const colors = useColorScheme();

  return (
    <div
      className="overflow-hidden rounded-2xl border text-sm shadow-sm"
      style={{ borderColor: colors.$24, backgroundColor: colors.$1 }}
    >
      {children}
    </div>
  );
}
