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
import { InputLabel } from '$app/components/forms';
import { Icon } from '$app/components/icons/Icon';

const IconTile = styled.button`
  color: ${({ theme }) => theme.color};
  background-color: ${({ theme }) => theme.backgroundColor};

  &:hover {
    background-color: ${({ theme }) => theme.hoverColor};
  }
`;

interface Props {
  value: string | undefined;
  onChange: (icon: string | undefined) => void;
}

export function SavedViewIconPicker(props: Props) {
  const [t] = useTranslation();

  const colors = useColorScheme();

  const { value, onChange } = props;

  const icons = [undefined, ...Object.keys(SAVED_VIEW_ICONS)];

  const selectedTheme = {
    color: colors.$1,
    backgroundColor: colors.$18,
    hoverColor: colors.$18,
  };

  const defaultTheme = {
    color: colors.$16,
    backgroundColor: 'transparent',
    hoverColor: colors.$20,
  };

  const isSelected = (icon: string | undefined) => {
    return getSavedViewIcon(icon) === getSavedViewIcon(value);
  };

  return (
    <div>
      <InputLabel className="mb-1">{t('icon')}</InputLabel>

      <div className="grid grid-cols-8 gap-1 sm:grid-cols-12">
        {icons.map((icon) => (
          <IconTile
            key={icon ?? 'default'}
            type="button"
            aria-label={icon ?? 'default'}
            aria-pressed={isSelected(icon)}
            className="flex aspect-square items-center justify-center rounded-md"
            theme={isSelected(icon) ? selectedTheme : defaultTheme}
            onClick={() => onChange(icon)}
          >
            <Icon element={getSavedViewIcon(icon)} color="currentColor" />
          </IconTile>
        ))}
      </div>
    </div>
  );
}
