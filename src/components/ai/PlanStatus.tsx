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
import { useColorScheme } from '$app/common/colors';
import { AiPlanStatus } from '$app/common/interfaces/ai';
import { Badge, BadgeVariant } from '$app/components/Badge';
import { Spinner } from '$app/components/Spinner';
import { AiPlanEntry } from './common/hooks';

interface Props {
  plan: AiPlanEntry;
  isActive: boolean;
}

const BADGES: Partial<Record<AiPlanStatus, [BadgeVariant, string]>> = {
  done: ['green', 'created'],
  failed: ['red', 'failed'],
  cancelled: ['generic', 'cancelled'],
  opened: ['generic', 'ai_opened_in_editor'],
};

export function PlanStatus({ plan, isActive }: Props) {
  const [t] = useTranslation();
  const colors = useColorScheme();

  if (plan.status === 'confirmed' || plan.status === 'executing') {
    return (
      <div
        className="flex items-center gap-2 text-xs"
        style={{ color: colors.$22 }}
      >
        <Spinner />

        <span>
          {t('creating')}
          {plan.progress &&
            plan.progress.total > 1 &&
            ` ${plan.progress.done}/${plan.progress.total}`}
        </span>
      </div>
    );
  }

  if (plan.status === 'ready') {
    return isActive ? <Badge variant="primary">{t('ai_ready')}</Badge> : null;
  }

  const badge = BADGES[plan.status];

  return badge ? <Badge variant={badge[0]}>{t(badge[1])}</Badge> : null;
}
