/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { useMemo } from 'react';
import { useOutletContext } from 'react-router-dom';
import { EntityLocations } from '$app/pages/clients/common/components/Locations';
import { VendorContext } from '../../edit/Edit';

export default function Locations() {
  const context: VendorContext = useOutletContext();
  const { vendor, setErrors } = context;

  const locations = useMemo(
    () => vendor?.locations?.filter((location) => !location.archived_at),
    [vendor?.locations]
  );

  return (
    <EntityLocations
      entity="vendor"
      entityId={vendor?.id}
      locations={locations}
      setErrors={setErrors}
    />
  );
}
