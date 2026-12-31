/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { roundToPrecision } from '$app/common/helpers/invoices/round';
import { useCurrentCompany } from '$app/common/hooks/useCurrentCompany';
import { useResolveCurrency } from '$app/common/hooks/useResolveCurrency';
import { Expense } from '$app/common/interfaces/expense';

export interface ExpenseMarkup {
  percent: number;
  minimum: number;
}

type ExpenseCost = Pick<
  Expense,
  | 'amount'
  | 'currency_id'
  | 'foreign_amount'
  | 'invoice_currency_id'
  | 'exchange_rate'
>;

export function useExpensePrice() {
  const company = useCurrentCompany();
  const resolveCurrency = useResolveCurrency();

  const companyCurrencyId = company?.settings.currency_id;

  const defaultMarkup: ExpenseMarkup = {
    percent: Number(company?.settings.default_expense_markup) || 0,
    minimum: Number(company?.settings.minimum_expense_markup) || 0,
  };

  const getExchangeRate = (currencyId: string) => {
    const currency = resolveCurrency(currencyId);
    const companyCurrency = resolveCurrency(companyCurrencyId);

    if (!currency || !companyCurrency) {
      return 0;
    }

    return currency.exchange_rate / companyCurrency.exchange_rate;
  };

  const getCost = (amount: number, invoiceCurrencyId: string): ExpenseCost => {
    const exchangeRate = getExchangeRate(invoiceCurrencyId);
    const precision = resolveCurrency(invoiceCurrencyId)?.precision;

    if (!exchangeRate || invoiceCurrencyId === companyCurrencyId) {
      return {
        amount,
        currency_id: companyCurrencyId,
        foreign_amount: 0,
        invoice_currency_id: '',
        exchange_rate: 1,
      };
    }

    return {
      amount,
      currency_id: companyCurrencyId,
      foreign_amount: roundToPrecision(amount * exchangeRate, precision),
      invoice_currency_id: invoiceCurrencyId,
      exchange_rate: exchangeRate,
    };
  };

  const getPrice = (expense: ExpenseCost, markup = defaultMarkup) => {
    const isConverted = expense.foreign_amount > 0;

    const cost = isConverted ? expense.foreign_amount : expense.amount;
    const currencyId = isConverted
      ? expense.invoice_currency_id
      : expense.currency_id || companyCurrencyId;

    const percentMarkup = (cost * markup.percent) / 100;
    const minimumMarkup = markup.minimum * getExchangeRate(currencyId);

    const isMinimumHigher = cost > 0 && minimumMarkup > percentMarkup;
    const appliedMarkup = isMinimumHigher ? minimumMarkup : percentMarkup;

    if (!appliedMarkup) {
      return cost;
    }

    return roundToPrecision(
      cost + appliedMarkup,
      resolveCurrency(currencyId)?.precision
    );
  };

  return { defaultMarkup, getCost, getPrice };
}
