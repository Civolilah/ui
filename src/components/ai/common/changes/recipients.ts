/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { orderBy, uniqBy } from 'lodash';
import { AiRecordType } from '$app/common/interfaces/ai';
import { Client } from '$app/common/interfaces/client';
import { ClientContact } from '$app/common/interfaces/client-contact';
import { AiRecord, settingOf } from '../records';

const COPIED_CONTACTS = 4;

const canReceive = ({ email, is_locked }: ClientContact) => {
  return Boolean(email?.trim()) && !is_locked;
};

export const recipientsOf = (type: AiRecordType, record: AiRecord) => {
  const client: Client | undefined = record.client;

  if (!client?.contacts) {
    return undefined;
  }

  const source = type === 'payment' ? record.invoices?.[0] : record;

  const invited = client.contacts.filter(({ id }) =>
    source?.invitations?.some(
      ({ client_contact_id }: AiRecord) => client_contact_id === id
    )
  );

  if (type === 'payment') {
    const contacts =
      invited.length && settingOf(client, 'payment_email_all_contacts')
        ? invited.filter(({ send_email }) => send_email)
        : orderBy(
            client.contacts,
            ['is_primary', 'send_email'],
            ['desc', 'desc']
          ).slice(0, 1);

    return contacts.filter(({ email }) => email?.trim());
  }

  const recipients = invited.filter(canReceive);

  const copied = client.contacts
    .filter((contact) => contact.cc_only && canReceive(contact))
    .slice(0, COPIED_CONTACTS);

  return recipients.length ? uniqBy([...recipients, ...copied], 'id') : [];
};

export const contactLabel = ({
  first_name,
  last_name,
  email,
}: ClientContact) => {
  const name = `${first_name} ${last_name}`.trim();

  return name ? `${name} <${email}>` : email;
};
