import classNames from 'classnames';
import React from 'react';
import { CSSProperties } from 'styled-components';
import { useColorScheme } from '$app/common/colors';
import { useAccentColor } from '$app/common/hooks/useAccentColor';
import {
  hexToRGB,
  isColorLight,
  useAdjustColorDarkness,
} from '$app/common/hooks/useAdjustColorDarkness';
import { resolveCellMaxWidth } from '$app/common/hooks/useResizeColumn';
import CommonProps from '../../common/interfaces/common-props.interface';

interface Props extends CommonProps {
  colSpan?: number;
  rowSpan?: number;
  width?: string;
  customizeTextColor?: boolean;
  resizable?: string;
  withoutPadding?: boolean;
  style?: CSSProperties;
}

export function Td$(props: Props) {
  const { customizeTextColor } = props;

  const adjustColorDarkness = useAdjustColorDarkness();

  const colors = useColorScheme();
  const accentColor = useAccentColor();
  const { red, green, blue, hex } = hexToRGB(accentColor);

  const darknessAmount = isColorLight(red, green, blue) ? -220 : 220;

  const color = customizeTextColor
    ? adjustColorDarkness(hex, darknessAmount)
    : colors.$3;

  return <HtmlTd {...props} color={color} />;
}

interface HtmlTdProps extends Props {
  color: string;
}

function HtmlTd(props: HtmlTdProps) {
  return (
    <td
      width={props.width}
      colSpan={props.colSpan}
      rowSpan={props.rowSpan}
      onClick={props.onClick}
      className={classNames(
        `text-sm break-words ${props.className} overflow-hidden whitespace-nowrap text-ellipsis`,
        {
          'px-2 lg:px-2.5 xl:px-4 py-2': !props.withoutPadding,
        }
      )}
      style={{
        color: props.color,
        maxWidth: resolveCellMaxWidth(props.resizable),
        ...props.style,
      }}
    >
      {props.children}
    </td>
  );
}

export const Td = React.memo(Td$);
