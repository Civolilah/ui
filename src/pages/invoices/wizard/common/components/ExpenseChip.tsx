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
import { useAccentColor } from '$app/common/hooks/useAccentColor';
import { Plus } from '$app/components/icons/Plus';
import { hexToRgba } from '../helpers/hex-to-rgba';

interface Props {
  onClick: () => void;
}

export function ExpenseChip({ onClick }: Props) {
  const accentColor = useAccentColor();
  const [t] = useTranslation();

  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 border transition-opacity hover:opacity-75"
      style={{
        borderRadius: '0.375rem',
        borderColor: hexToRgba(accentColor, 0.35),
        color: accentColor,
        backgroundColor: hexToRgba(accentColor, 0.1),
        fontWeight: 500,
      }}
    >
      <Plus size="0.6875rem" color={accentColor} />
      {t('create_expense')}
    </button>
  );
}
