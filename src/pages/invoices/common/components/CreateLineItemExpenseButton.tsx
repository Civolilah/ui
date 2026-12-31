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
import { useTranslation } from 'react-i18next';
import { useColorScheme } from '$app/common/colors';
import { InvoiceItem } from '$app/common/interfaces/invoice-item';
import { SackCoins } from '$app/components/icons/SackCoins';
import { Tooltip } from '$app/components/Tooltip';
import { canLinkExpense } from '../helpers/can-link-expense';

interface Props {
  lineItem: InvoiceItem;
  onClick: (lineItem: InvoiceItem) => unknown;
}

export function CreateLineItemExpenseButton(props: Props) {
  const [t] = useTranslation();

  const { lineItem, onClick } = props;

  const colors = useColorScheme();

  return (
    <Tooltip
      className={classNames('ml-auto', {
        invisible: !canLinkExpense(lineItem),
      })}
      message={t('create_expense') as string}
      placement="top"
      width="auto"
      withoutArrow
      withoutWrapping
      appendToBody
    >
      <button
        type="button"
        className="block ml-2"
        aria-label={t('create_expense') as string}
        onClick={() => onClick(lineItem)}
      >
        <SackCoins size="1.15rem" color={colors.$3} />
      </button>
    </Tooltip>
  );
}
