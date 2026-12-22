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
import { ReactNode } from 'react';
import styled from 'styled-components';
import { useColorScheme } from '$app/common/colors';
import { Tooltip } from '$app/components/Tooltip';

const StyledButton = styled.button`
  color: ${({ theme }) => theme.color};

  &:hover {
    color: ${({ theme }) => theme.hoverColor};
    background-color: ${({ theme }) => theme.hoverBackgroundColor};
  }
`;

interface Props {
  label: string;
  hoverColor?: string;
  disabled: boolean;
  children: ReactNode;
  onClick: () => void;
}

export function SavedViewActionButton(props: Props) {
  const colors = useColorScheme();

  const { label, hoverColor, disabled, children, onClick } = props;

  return (
    <Tooltip
      message={label}
      placement="top"
      width="auto"
      withoutArrow
      withoutWrapping
      appendToBody
    >
      <StyledButton
        type="button"
        aria-label={label}
        className={classNames(
          'flex h-8 w-8 items-center justify-center rounded-md',
          'disabled:cursor-not-allowed disabled:opacity-50'
        )}
        theme={{
          color: colors.$16,
          hoverColor: hoverColor ?? colors.$3,
          hoverBackgroundColor: colors.$20,
        }}
        disabled={disabled}
        onClick={onClick}
      >
        {children}
      </StyledButton>
    </Tooltip>
  );
}
