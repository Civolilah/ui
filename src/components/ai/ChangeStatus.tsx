/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { useTranslation } from 'react-i18next';
import { AiChangeStatus } from '$app/common/interfaces/ai';
import { Badge, BadgeVariant } from '$app/components/Badge';
import { Spinner } from '$app/components/Spinner';

interface Props {
  status: AiChangeStatus;
}

const BADGES: Record<
  Exclude<AiChangeStatus, 'executing'>,
  [BadgeVariant, string]
> = {
  ready: ['primary', 'ai_ready'],
  done: ['green', 'done'],
  failed: ['red', 'failed'],
  unknown: ['yellow', 'unknown'],
  cancelled: ['generic', 'cancelled'],
};

export function ChangeStatus({ status }: Props) {
  const [t] = useTranslation();

  if (status === 'executing') {
    return <Spinner />;
  }

  const [variant, label] = BADGES[status];

  return <Badge variant={variant}>{t(label)}</Badge>;
}
