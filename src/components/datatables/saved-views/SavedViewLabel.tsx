/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { useColorScheme } from '$app/common/colors';
import { getSavedViewIcon } from '$app/common/constants/saved-view-icons';
import { Icon } from '$app/components/icons/Icon';

interface Props {
  name: string;
  icon: string | undefined;
}

export function SavedViewLabel(props: Props) {
  const colors = useColorScheme();

  const { name, icon } = props;

  return (
    <div className="flex min-w-0 items-center gap-x-3">
      <div
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md"
        style={{ backgroundColor: colors.$15 }}
      >
        <Icon element={getSavedViewIcon(icon)} size={18} color={colors.$3} />
      </div>

      <span className="truncate font-medium">{name}</span>
    </div>
  );
}
