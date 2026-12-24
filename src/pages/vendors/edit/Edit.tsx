/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { AxiosError } from 'axios';
import { cloneDeep, isEqual, omit, set } from 'lodash';
import { Dispatch, SetStateAction, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Outlet, useParams } from 'react-router-dom';
import { endpoint } from '$app/common/helpers';
import { request } from '$app/common/helpers/request';
import { route } from '$app/common/helpers/route';
import { toast } from '$app/common/helpers/toast/toast';
import { $refetch } from '$app/common/hooks/useRefetch';
import { useTitle } from '$app/common/hooks/useTitle';
import { ValidationBag } from '$app/common/interfaces/validation-bag';
import { Vendor } from '$app/common/interfaces/vendor';
import { VendorContact } from '$app/common/interfaces/vendor-contact';
import { useVendorQuery } from '$app/common/queries/vendor';
import { Page } from '$app/components/Breadcrumbs';
import { Default } from '$app/components/layouts/Default';
import { PreviousNextNavigation } from '$app/components/PreviousNextNavigation';
import { ResourceActions } from '$app/components/ResourceActions';
import { Tabs } from '$app/components/Tabs';
import { useHandleCompanySave } from '$app/pages/settings/common/hooks/useHandleCompanySave';
import { useActions } from '../common/hooks/useActions';
import { useTabs } from '../common/hooks/useTabs';

export interface VendorContext {
  vendor: Vendor | undefined;
  setVendor: Dispatch<SetStateAction<Vendor | undefined>>;
  contacts: Partial<VendorContact>[];
  setContacts: Dispatch<SetStateAction<Partial<VendorContact>[]>>;
  errors: ValidationBag | undefined;
  setErrors: Dispatch<SetStateAction<ValidationBag | undefined>>;
}

export default function Edit() {
  const { documentTitle } = useTitle('edit_vendor');

  const [t] = useTranslation();

  const { id } = useParams();
  const { data } = useVendorQuery({ id });

  const [vendor, setVendor] = useState<Vendor>();
  const [errors, setErrors] = useState<ValidationBag>();
  const [isFormBusy, setIsFormBusy] = useState<boolean>(false);
  const [contacts, setContacts] = useState<Partial<VendorContact>[]>([]);

  const actions = useActions();
  const tabs = useTabs({ vendor });

  const pages: Page[] = [
    { name: t('vendors'), href: '/vendors' },
    {
      name: data?.name || t('edit_vendor'),
      href: route('/vendors/:id/edit', { id }),
    },
  ];

  const lastSyncedVendorRef = useRef<Vendor>();

  useEffect(() => {
    if (data) {
      const relatedFields = ['locations', 'documents', 'updated_at'];
      const hasOnlyRelatedChanges = isEqual(
        omit(data, relatedFields),
        omit(lastSyncedVendorRef.current, relatedFields)
      );

      if (hasOnlyRelatedChanges) {
        setVendor(
          (current) =>
            current && {
              ...current,
              locations: data.locations,
              documents: data.documents,
              updated_at: data.updated_at,
            }
        );
      } else {
        setVendor({ ...data });

        setContacts(cloneDeep(data.contacts));
      }

      lastSyncedVendorRef.current = data;
    }
  }, [data]);

  const saveCompany = useHandleCompanySave();

  const onSave = async () => {
    if (isFormBusy) {
      return;
    }

    toast.processing();
    set(vendor as Vendor, 'contacts', contacts);
    setIsFormBusy(true);

    await saveCompany({ excludeToasters: true });

    request('PUT', endpoint('/api/v1/vendors/:id', { id }), vendor)
      .then(() => {
        toast.success('updated_vendor');

        $refetch(['vendors']);
      })
      .catch((error: AxiosError<ValidationBag>) => {
        if (error.response?.status === 422) {
          toast.dismiss();
          setErrors(error.response.data);
        }
      })
      .finally(() => setIsFormBusy(false));
  };

  return (
    <Default
      title={documentTitle}
      breadcrumbs={pages}
      navigationTopRight={
        vendor && (
          <ResourceActions
            onSaveClick={onSave}
            resource={vendor}
            actions={actions}
            disableSaveButton={!vendor || isFormBusy}
          />
        )
      }
      afterBreadcrumbs={<PreviousNextNavigation entity="vendor" />}
    >
      {vendor && (
        <div className="space-y-4">
          <Tabs tabs={tabs} />

          <Outlet
            context={{
              vendor,
              setVendor,
              contacts,
              setContacts,
              errors,
              setErrors,
            }}
          />
        </div>
      )}
    </Default>
  );
}
