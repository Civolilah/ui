/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { t } from 'i18next';
import { cloneDeep } from 'lodash';
import { trans } from '$app/common/helpers';
import { InvoiceSum } from '$app/common/helpers/invoices/invoice-sum';
import { InvoiceSumInclusive } from '$app/common/helpers/invoices/invoice-sum-inclusive';
import { Currency } from '$app/common/interfaces/currency';
import { Invoice } from '$app/common/interfaces/invoice';
import { company, currencyOf } from './context';
import { AiRecord } from './records';

const surchargeLabel = (index: number) => {
  const label = company().custom_fields?.[`surcharge${index}`];

  return label?.split('|')[0] || t('surcharge');
};

export const calculate = (document: AiRecord, currencyId: string) => {
  const Sum = document.uses_inclusive_taxes ? InvoiceSumInclusive : InvoiceSum;

  const sum = new Sum(
    cloneDeep(document) as Invoice,
    currencyOf(currencyId) as Currency,
    company().settings.e_invoice_type
  ).build();

  const taxes = [...sum.getTotalTaxMap().all(), ...sum.getTaxMap().all()];

  const steps = [
    { label: t('subtotal'), amount: sum.getSubTotal() },
    { label: t('discount'), amount: -sum.getTotalDiscount() },
    ...taxes.map(({ name, total }) => ({
      label: document.uses_inclusive_taxes
        ? trans('assistant_step_included', { tax: name })
        : name,
      amount: total,
    })),
    ...[1, 2, 3, 4].map((index) => ({
      label: surchargeLabel(index),
      amount: Number(document[`custom_surcharge${index}`] ?? 0),
    })),
  ].filter(({ amount }, index) => !index || amount);

  return {
    steps,
    total: sum.total,
    lines: sum.invoice.line_items.map(({ line_total }) => line_total),
  };
};
