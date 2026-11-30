/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2024. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import type { AxiosError } from 'axios';
import { toast } from '$app/common/helpers/toast/toast';

function normalizeName(name: string): string {
  return name
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function getDocumentNameFromFile(
  file: File,
  fallback = 'Untitled document'
): string {
  const name = file.name.replace(/\.[^/.]+$/, '').trim();
  return name ? normalizeName(name) : fallback;
}

export function canActivateUpgradeButton(
  pricing: { pro_rata_raw: number } | null,
  isLoading: boolean
): boolean {
  return Boolean(pricing && !isLoading && pricing.pro_rata_raw > 0);
}

export async function toastDownloadError(error: AxiosError<Blob>) {
  const message: string | undefined = await error.response?.data
    ?.text()
    .then((text) => JSON.parse(text).message)
    .catch(() => undefined);

  if (error.response?.status === 400) {
    toast.error('not_ready_for_download');
  } else {
    toast.error(message || 'something_went_wrong');
  }
}
