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
import { LuSparkles } from 'react-icons/lu';
import { useColorScheme } from '$app/common/colors';
import { useAccentColor } from '$app/common/hooks/useAccentColor';
import { useCurrentCompanyUser } from '$app/common/hooks/useCurrentCompanyUser';
import { Icon } from '$app/components/icons/Icon';
import { Suggestions } from './Suggestions';

const STARTERS: [string, string][] = [
  ['find_invoices', 'assistant_starter_overdue'],
  ['find_clients', 'assistant_starter_top_debtor'],
  ['find_payments', 'assistant_starter_payments'],
  ['cashflow_outlook', 'assistant_starter_cashflow'],
  ['review_account', 'assistant_starter_review'],
];

export function Welcome() {
  const [t] = useTranslation();
  const colors = useColorScheme();
  const accentColor = useAccentColor();
  const companyUser = useCurrentCompanyUser();

  const tools = companyUser?.assistant?.tools ?? [];

  return (
    <div className="my-auto flex flex-col items-center px-2 text-center">
      <div
        className="flex h-12 w-12 items-center justify-center rounded-full"
        style={{ backgroundColor: `${accentColor}1a` }}
      >
        <Icon element={LuSparkles} size={22} color={accentColor} />
      </div>

      <p className="mt-4 text-lg font-medium">{t('assistant_empty_heading')}</p>

      <p className="mb-6 mt-1 text-sm leading-6" style={{ color: colors.$22 }}>
        {t('assistant_empty_body')}
      </p>

      <Suggestions
        suggestions={STARTERS.filter(([tool]) => tools.includes(tool)).map(
          ([, text]) => t(text)
        )}
      />
    </div>
  );
}
