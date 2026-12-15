/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { sanitizeHTML } from '$app/common/helpers/html-string';

export const sanitizeTaskDescription = (value: string) => {
  return sanitizeHTML(value.replace(/\r\n?/g, '\n'), {
    ALLOWED_TAGS: [],
    ALLOWED_ATTR: [],
    KEEP_CONTENT: true,
    USE_PROFILES: { html: false },
  });
};
