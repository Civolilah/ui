/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import dayjs from 'dayjs';
import timezone from 'dayjs/plugin/timezone';
import utc from 'dayjs/plugin/utc';
import { ModuleBitmask } from '$app/common/enums/module-bitmask';
import { date, endpoint } from '$app/common/helpers';
import { Number as NumberHelper } from '$app/common/helpers/number';
import { customPaymentTypeLabel } from '$app/common/helpers/payment-types/payment-type-labels';
import { request } from '$app/common/helpers/request';
import {
  PermissionResource,
  Permissions,
} from '$app/common/hooks/permissions/useHasPermission';
import { CompanyUser } from '$app/common/interfaces/company-user';
import { Statics } from '$app/common/interfaces/statics';
import { store } from '$app/common/stores/store';

dayjs.extend(utc);
dayjs.extend(timezone);

export const CREDIT_PAYMENT_TYPE = '32';

let cachedStatics: Statics | undefined;

export const companyUser = (): CompanyUser => {
  const { api, currentIndex } = store.getState().companyUsers;

  return api[currentIndex];
};

export const company = () => {
  return companyUser().company;
};

export const userId = (): string => {
  return store.getState().user.user.id;
};

export const isAdmin = () => {
  const { is_admin, is_owner } = companyUser();

  return is_admin || is_owner;
};

export const can = (permission: Permissions, resource?: PermissionResource) => {
  const { permissions = '' } = companyUser();
  const [action] = permission.split('_');

  return (
    isAdmin() ||
    permissions.includes(permission) ||
    permissions.includes(`${action}_all`) ||
    resource?.user_id === userId() ||
    resource?.assigned_user_id === userId()
  );
};

export const isEnabled = (module: ModuleBitmask) => {
  return Boolean(company().enabled_modules & module);
};

export const loadStatics = async () => {
  if (!cachedStatics) {
    const response = await request(
      'GET',
      endpoint('/api/v1/statics'),
      undefined,
      { skipIntercept: true }
    );

    cachedStatics = response.data as Statics;
  }

  return cachedStatics;
};

export const statics = () => {
  return cachedStatics as Statics;
};

export const currencyOf = (id?: string) => {
  return statics().currencies.find(
    (currency) => currency.id === (id || company().settings.currency_id)
  );
};

const countryOf = (id?: string) => {
  return statics().countries.find(
    (country) => country.id === (id || company().settings.country_id)
  );
};

export const money = (value: number, currencyId?: string) => {
  const currency = currencyOf(currencyId);
  const country = countryOf();

  return currency && country
    ? NumberHelper.formatMoney(value, currency, country, {
        showCurrencyCode: company().settings.show_currency_code,
      })
    : String(value);
};

export const formatDate = (value: string) => {
  const format = statics().date_formats.find(
    ({ id }) => id === company().settings.date_format_id
  );

  return date(value, format?.format_moment ?? 'YYYY-MM-DD');
};

export const timeZone = () => {
  return statics().timezones.find(
    ({ id }) => id === company().settings.timezone_id
  )?.name;
};

export const now = () => {
  return dayjs().tz(timeZone());
};

export const today = () => {
  return now().format('YYYY-MM-DD');
};

export const simplify = (name = '') => {
  return name.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, '');
};

export const paymentTypeName = (id?: string) => {
  const name = statics().payment_types.find((type) => type.id === id)?.name;

  return (
    customPaymentTypeLabel(company().settings.translations, id ?? '') || name
  );
};

export const paymentTypeId = (wanted: string) => {
  return statics().payment_types.find(({ id, name }) => {
    return (
      id !== CREDIT_PAYMENT_TYPE &&
      [name, paymentTypeName(id) ?? ''].map(simplify).includes(simplify(wanted))
    );
  })?.id;
};
