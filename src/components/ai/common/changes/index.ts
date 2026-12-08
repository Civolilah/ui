/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { BULK_CHANGES } from './bulk';
import { AiChangeTool } from './change';
import { DOCUMENT_CHANGES } from './documents';
import { PAYMENT_CHANGES } from './payment';
import { RECORD_CHANGES } from './records';

export const CHANGES: Record<string, AiChangeTool> = {
  ...BULK_CHANGES,
  ...DOCUMENT_CHANGES,
  ...PAYMENT_CHANGES,
  ...RECORD_CHANGES,
};
