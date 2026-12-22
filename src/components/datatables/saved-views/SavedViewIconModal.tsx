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
import styled from 'styled-components';
import { useColorScheme } from '$app/common/colors';
import {
  getSavedViewIcon,
  SAVED_VIEW_ICONS,
} from '$app/common/constants/saved-view-icons';
import { Icon } from '$app/components/icons/Icon';
import { Modal } from '$app/components/Modal';

const IconTile = styled.button`
  border-color: ${({ theme }) => theme.borderColor};

  &:hover {
    background-color: ${({ theme }) => theme.hoverColor};
  }
`;

interface Props {
  currentIcon: string | undefined;
  onClose: () => void;
  onSelect: (icon: string | undefined) => void;
}

export function SavedViewIconModal(props: Props) {
  const [t] = useTranslation();

  const colors = useColorScheme();

  const { currentIcon, onClose, onSelect } = props;

  const icons = [undefined, ...Object.keys(SAVED_VIEW_ICONS)];

  return (
    <Modal title={t('choose_icon')} visible onClose={onClose}>
      <div className="grid grid-cols-6 gap-2 sm:grid-cols-8">
        {icons.map((icon) => (
          <IconTile
            key={icon ?? 'default'}
            type="button"
            title={icon ? undefined : t('default')}
            className="flex aspect-square items-center justify-center rounded-md border"
            theme={{
              borderColor:
                getSavedViewIcon(icon) === getSavedViewIcon(currentIcon)
                  ? colors.$3
                  : colors.$24,
              hoverColor: colors.$20,
            }}
            onClick={() => onSelect(icon)}
          >
            <Icon element={getSavedViewIcon(icon)} color={colors.$3} />
          </IconTile>
        ))}
      </div>
    </Modal>
  );
}
