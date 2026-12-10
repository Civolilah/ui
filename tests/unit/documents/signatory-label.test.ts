/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2026. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { describe, expect, test } from 'vitest';
import { buildContactLabel } from '$app/pages/documents/common/components/AsyncSignatorySelector';

describe('buildContactLabel', () => {
  test('formats full name, email, and client name together', () => {
    const label = buildContactLabel(
      { name: 'Acme' },
      { first_name: 'Jane', last_name: 'Doe', email: 'jane@acme.com' }
    );

    expect(label).toBe('Jane Doe (jane@acme.com) - Acme');
  });

  test('formats name and client name when email is blank', () => {
    const label = buildContactLabel(
      { name: 'Acme' },
      { first_name: 'Jane', last_name: '', email: '' }
    );

    expect(label).toBe('Jane - Acme');
  });

  test('falls back to email when contact name is blank or whitespace', () => {
    const billingLabel = buildContactLabel(
      { name: 'Acme' },
      { first_name: '', last_name: '', email: 'billing@acme.com' }
    );

    const legalLabel = buildContactLabel(
      { name: 'Acme' },
      { first_name: '   ', last_name: '  ', email: ' legal@acme.com ' }
    );

    expect(billingLabel).toBe('billing@acme.com - Acme');
    expect(legalLabel).toBe('legal@acme.com - Acme');
  });

  test('falls back to client name when contact has neither name nor email', () => {
    const label = buildContactLabel(
      { name: 'Acme' },
      { first_name: '', last_name: '', email: '' }
    );

    expect(label).toBe('Acme');
  });

  test('omits client separator when client name is blank', () => {
    const label = buildContactLabel(
      { name: '' },
      { first_name: '', last_name: '', email: 'solo@acme.com' }
    );

    expect(label).toBe('solo@acme.com');
  });
});
