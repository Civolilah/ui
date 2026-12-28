/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import classNames from 'classnames';
import { useTranslation } from 'react-i18next';
import { useOutletContext, useParams } from 'react-router-dom';
import { useColorScheme } from '$app/common/colors';
import { endpoint } from '$app/common/helpers';
import { useHasPermission } from '$app/common/hooks/permissions/useHasPermission';
import { useEntityAssigned } from '$app/common/hooks/useEntityAssigned';
import { $refetch } from '$app/common/hooks/useRefetch';
import { Card } from '$app/components/cards';
import { DocumentsTable } from '$app/components/DocumentsTable';
import { Upload } from '$app/pages/settings/company/documents/components';
import { VendorContext } from '../../edit/Edit';

export default function Documents() {
  const [t] = useTranslation();

  const { id } = useParams();
  const colors = useColorScheme();

  const context: VendorContext = useOutletContext();
  const { vendor } = context;

  const hasPermission = useHasPermission();
  const entityAssigned = useEntityAssigned();

  const onSuccess = () => {
    $refetch(['vendors']);
  };

  return (
    <Card
      title={t('documents')}
      className="shadow-sm"
      style={{ borderColor: colors.$24 }}
      headerStyle={{ borderColor: colors.$20 }}
    >
      <div
        className={classNames('flex w-full px-6 py-2', {
          'flex-col items-center': id,
        })}
      >
        {id ? (
          <>
            <div className="w-full lg:w-2/3">
              <Upload
                widgetOnly
                endpoint={endpoint('/api/v1/vendors/:id/upload', { id })}
                onSuccess={onSuccess}
              />
            </div>

            <div className="w-full lg:w-2/3">
              <DocumentsTable
                documents={vendor?.documents || []}
                onDocumentDelete={onSuccess}
                disableEditableOptions={
                  !entityAssigned(vendor, true) && !hasPermission('edit_vendor')
                }
              />
            </div>
          </>
        ) : (
          <div className="text-sm">{t('save_to_upload_documents')}.</div>
        )}
      </div>
    </Card>
  );
}
