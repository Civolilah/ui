/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { AxiosError, AxiosResponse } from 'axios';
import { endpoint } from '$app/common/helpers';
import { request } from '$app/common/helpers/request';
import { toast } from '$app/common/helpers/toast/toast';
import { ValidationBag } from '$app/common/interfaces/validation-bag';

export type PortalEntity =
  | 'invoice'
  | 'quote'
  | 'credit'
  | 'recurring_invoice'
  | 'purchase_order';

export type PortalTarget =
  | { entity: PortalEntity; key: string }
  | { contact_key: string };

export function useOpenPortal() {
  return (target: PortalTarget) => {
    const key = 'contact_key' in target ? target.contact_key : target.key;

    if (!key) {
      return;
    }

    const tab = window.open('', '_blank');

    if (tab) {
      tab.opener = null;
    }

    request('POST', endpoint('/api/v1/one_time_token/temporary_url'), {
      context: 'portal',
      ...target,
    })
      .then((response: AxiosResponse<string>) => {
        const url =
          typeof response?.data === 'string' ? response.data.trim() : '';

        if (!url.startsWith('http')) {
          tab?.close();

          if (response) {
            toast.error();
          }

          return;
        }

        if (tab) {
          tab.location.replace(url);
        } else {
          window.open(url, '_blank', 'noopener');
        }
      })
      .catch((error: AxiosError<ValidationBag>) => {
        tab?.close();

        if (error.response?.status === 422) {
          const [message] =
            Object.values(error.response.data.errors ?? {})[0] ?? [];

          toast.error(message ?? error.response.data.message);
        }
      });
  };
}
