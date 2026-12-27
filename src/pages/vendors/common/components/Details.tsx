/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { useOutletContext, useParams } from 'react-router-dom';
import { Form } from '../../edit/components/Form';
import { VendorContext } from '../../edit/Edit';

export default function Details() {
  const { id } = useParams();

  const context: VendorContext = useOutletContext();
  const { vendor, setVendor, contacts, setContacts, errors } = context;

  if (!vendor) {
    return null;
  }

  return (
    <Form
      vendor={vendor}
      setVendor={setVendor}
      errors={errors}
      contacts={contacts}
      setContacts={setContacts}
      page={id ? 'edit' : 'create'}
    />
  );
}
