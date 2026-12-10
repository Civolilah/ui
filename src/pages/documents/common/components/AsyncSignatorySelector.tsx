/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2024. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import type { SignatorySelectorProps } from '@docuninja/builder2.0';
import collect from 'collect.js';
import { get } from 'lodash';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { endpoint } from '$app/common/helpers';
import { request } from '$app/common/helpers/request';
import { Client } from '$app/common/interfaces/client';
import { ClientContact } from '$app/common/interfaces/client-contact';
import { InputLabel } from '$app/components/forms';
import { Combobox, Entry } from '$app/components/forms/Combobox';

interface Props {
  results: SignatorySelectorProps['results'];
  onSelect: SignatorySelectorProps['onSelect'];
  setCreateDialogOpen: (open: boolean) => void;
  signatories?: SignatorySelectorProps['signatories'];
  valuePrefix?: 'contact' | 'client';
  transformContact?: (
    client: Client,
    contactKey: string
  ) => Record<string, unknown> | null;
  transformPayload?: (
    client: Client,
    contactKey: string
  ) => Record<string, unknown>;
}

export function buildContactLabel(
  client: Pick<Client, 'name'>,
  contact: Pick<ClientContact, 'first_name' | 'last_name' | 'email'>
): string {
  const nameParts = [contact.first_name, contact.last_name]
    .map((part) => part?.trim())
    .filter(Boolean);
  const fullName = nameParts.length > 0 ? nameParts.join(' ') : null;
  const email = contact.email?.trim() || null;
  const clientName = client.name?.trim() || null;

  let contactLabel: string | null = null;

  if (fullName && email) {
    contactLabel = `${fullName} (${email})`;
  } else if (fullName) {
    contactLabel = fullName;
  } else if (email) {
    contactLabel = email;
  }

  if (contactLabel && clientName) {
    return `${contactLabel} - ${clientName}`;
  }

  if (contactLabel) {
    return contactLabel;
  }

  return clientName ?? '';
}

export function AsyncSignatorySelector({
  results,
  onSelect,
  setCreateDialogOpen,
  signatories,
  valuePrefix = 'contact',
  transformContact,
  transformPayload,
}: Props) {
  const [t] = useTranslation();

  const [pendingSelect, setPendingSelect] = useState<string>();
  const [clients, setClients] = useState<Client[]>([]);
  const [, setIsFetching] = useState(false);

  const lastSearchRef = useRef('');

  const existing = useMemo(
    () => (signatories ? collect(signatories).pluck('id').toArray() : []),
    [signatories]
  );

  const existingKeys = useMemo(
    () =>
      signatories
        ? collect(signatories)
            .filter((s) => s.metadata !== undefined)
            .map((s) => s.metadata?.contact_key)
            .toArray()
        : [],
    [signatories]
  );

  useEffect(() => {
    fetchClients('');
  }, []);

  const fetchClients = async (filter: string) => {
    setIsFetching(true);

    try {
      const response = await request(
        'GET',
        endpoint(`/api/v1/clients?per_page=500&status=active&filter=${filter}`)
      );

      setClients(response.data.data);
    } catch {
      //
    } finally {
      setIsFetching(false);
    }
  };

  const entries: Entry[] = useMemo(() => {
    const clientEntries: Entry[] = [];

    for (const client of clients) {
      for (const contact of client.contacts) {
        if (
          !contact.contact_key ||
          existingKeys.includes(contact.contact_key)
        ) {
          continue;
        }

        const value = `${valuePrefix}|${contact.contact_key}`;

        if (existing.includes(value)) {
          continue;
        }

        clientEntries.push({
          id: contact.id,
          label: buildContactLabel(client, contact),
          value,
          resource: client,
          eventType: 'internal' as const,
          searchable: [
            client.name,
            contact.first_name,
            contact.last_name,
            contact.email || '',
          ]
            .filter(Boolean)
            .join(' '),
        });
      }
    }

    const userEntries: Entry[] = collect(results)
      .filter((user: any) => user.type === 'user')
      .map((user: any) => ({
        ...user,
        id: user.value,
        value: `user|${user.value}`,
        eventType: 'internal' as const,
        searchable: user.label,
      }))
      .filter((user: any) => !existing.includes(user.value))
      .all();

    return [...clientEntries, ...userEntries];
  }, [clients, results, existing, existingKeys, valuePrefix]);

  const handleSearch = (query: string) => {
    if (query === lastSearchRef.current) {
      return;
    }

    lastSearchRef.current = query;

    fetchClients(query);
  };

  const handleChange = (entry: Entry) => {
    const value = entry.value?.toString() || '';

    if (value === 'create') {
      setCreateDialogOpen(true);

      return;
    }

    if (value.startsWith('user|')) {
      const id = value.replace('user|', '');

      const user = collect(results).firstWhere(
        'value',
        id
      ) as SignatorySelectorProps['results'][number];

      if (user) {
        onSelect(id, 'user', user.entity);
      }

      return;
    }

    if (value.startsWith(`${valuePrefix}|`)) {
      const contactKey = value.replace(`${valuePrefix}|`, '');

      let entity = clients?.find((client) =>
        client.contacts?.some((contact) => contact.contact_key === contactKey)
      );

      if (!entity) {
        entity = results.find(
          (r: any) => r.value === contactKey
        ) as unknown as any;
      }

      if (!entity) {
        return;
      }

      if (transformContact && transformPayload) {
        const contact = transformContact(entity as Client, contactKey);

        if (!contact) {
          return;
        }

        const transformed = transformPayload(entity, contactKey);

        onSelect(
          `${valuePrefix}|${transformed.contact_key || contactKey}`,
          'contact',
          contact as any,
          transformed
        );
      } else {
        onSelect(contactKey, valuePrefix as 'contact', entity as any);
      }
    }
  };

  useEffect(() => {
    const handler = (data: Event) => {
      const key = get(data, 'detail.data.contacts.0.contact_key');
      const id = `${valuePrefix}|${key}`;

      setPendingSelect(id);
      lastSearchRef.current = '';
      fetchClients('');
    };

    window.addEventListener('builder:signatory-created', handler);

    return () =>
      window.removeEventListener('builder:signatory-created', handler);
  }, [valuePrefix]);

  useEffect(() => {
    if (pendingSelect) {
      const entry = entries.find((e) => e.value === pendingSelect);

      if (entry) {
        handleChange(entry);
      }

      setPendingSelect(undefined);
    }
  }, [entries, pendingSelect]);

  return (
    <div className="space-y-3">
      <InputLabel className="mt-3">{t('select_user_or_client')}</InputLabel>

      <Combobox
        inputOptions={{
          value: null,
          placeholder: t('select_user_or_client') as string,
        }}
        entries={entries}
        entryOptions={{
          id: 'id',
          label: 'label',
          value: 'value',
          searchable: 'searchable',
        }}
        onChange={handleChange}
        onEmptyValues={handleSearch}
        clearInputAfterSelection
        action={{
          label: t('create_client'),
          visible: true,
          onClick: () => setCreateDialogOpen(true),
        }}
        withShadow
        portal
      />
    </div>
  );
}
