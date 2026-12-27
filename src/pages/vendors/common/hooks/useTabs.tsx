/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { route } from '$app/common/helpers/route';
import { Vendor } from '$app/common/interfaces/vendor';
import { DocumentsTabLabel } from '$app/components/DocumentsTabLabel';
import { Tab } from '$app/components/Tabs';

interface Props {
  vendor: Vendor | undefined;
}

export function useTabs({ vendor }: Props) {
  const [t] = useTranslation();

  const { id } = useParams();

  const numberOfLocations = vendor?.locations?.filter(
    (location) => !location.archived_at
  ).length;

  const tabs: Tab[] = [
    {
      name: t('edit'),
      href: route('/vendors/:id/edit', { id }),
    },
    {
      name: t('settings'),
      href: route('/vendors/:id/settings', { id }),
    },
    {
      name: t('documents'),
      href: route('/vendors/:id/documents', { id }),
      formatName: () => (
        <DocumentsTabLabel numberOfDocuments={vendor?.documents.length} />
      ),
    },
    {
      name: t('locations'),
      href: route('/vendors/:id/locations', { id }),
      formatName: () => (
        <div className="flex space-x-1">
          <span>{t('locations')}</span>
          {Boolean(numberOfLocations) && (
            <span className="font-bold">({numberOfLocations})</span>
          )}
        </div>
      ),
    },
  ];

  return tabs;
}
