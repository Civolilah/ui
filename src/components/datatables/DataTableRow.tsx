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
import { isEqual } from 'lodash';
import { memo, MouseEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useColorScheme } from '$app/common/colors';
import { DataTableColumns, DataTableResource } from '../DataTable';
import { Dropdown } from '../dropdown/Dropdown';
import { Checkbox } from '../forms';
import { Td, Tr } from '../tables';
import { DataTableRowActions } from './DataTableRowActions';

type RowColumn<T> = DataTableColumns<T>[number] & {
  isClickable: boolean;
};

interface CellsProps<T> {
  resource: T;
  columns: RowColumn<T>[];
  resizable: string;
  tdClassName?: string;
  withoutTdPadding?: boolean;
  withVerticalPadding: boolean;
  withResourcefulActions: boolean;
  onClick: (resource: T) => void;
}

function Cells<T extends DataTableResource>(props: CellsProps<T>) {
  const [t] = useTranslation();

  const {
    resource,
    columns,
    resizable,
    tdClassName,
    withoutTdPadding,
    withVerticalPadding,
    withResourcefulActions,
    onClick,
  } = props;

  const handleClick = (event: MouseEvent<HTMLTableCellElement>) => {
    const interactiveElement = (event.target as HTMLElement).closest(
      'a, button, input, select, textarea, [role="button"]'
    );

    if (!interactiveElement) {
      onClick(resource);
    }
  };

  const getContent = (column: RowColumn<T>) => {
    const value = resource[column.id as keyof T] as string | number;

    if (column.format) {
      return column.format(value, resource);
    }

    return value;
  };

  return (
    <>
      {columns.map((column, index) => (
        <Td
          key={index}
          className={classNames(
            {
              'cursor-pointer': column.isClickable,
              'py-4': withVerticalPadding,
            },
            tdClassName
          )}
          onClick={column.isClickable ? handleClick : undefined}
          withoutPadding={withoutTdPadding}
          resizable={`${resizable}.${column.id}`}
        >
          {getContent(column)}
        </Td>
      ))}

      {withResourcefulActions && (
        <Td>
          <Dropdown label={t('actions')} variant="secondary">
            <div>
              <DataTableRowActions resource={resource} />
            </div>
          </Dropdown>
        </Td>
      )}
    </>
  );
}

const MemoizedCells = memo(Cells, isEqual) as typeof Cells;

interface RowProps<T> extends CellsProps<T> {
  isSelected: boolean;
  withCheckbox: boolean;
  onSelect: (id: string) => void;
}

function Row<T extends DataTableResource>(props: RowProps<T>) {
  const { isSelected, withCheckbox, onSelect, ...cellsProps } = props;

  const colors = useColorScheme();

  const { id } = props.resource;

  return (
    <Tr
      className="border-b table-row"
      style={{
        borderColor: colors.$20,
        backgroundColor: isSelected ? colors.$7 : undefined,
      }}
      withoutBackgroundColor
    >
      {withCheckbox && (
        <Td className="cursor-pointer" onClick={() => onSelect(id)}>
          <Checkbox
            checked={isSelected}
            className="child-checkbox"
            value={id}
            id={id}
            cypressRef="dataTableCheckbox"
          />
        </Td>
      )}

      <MemoizedCells {...cellsProps} />
    </Tr>
  );
}

export const DataTableRow = memo(Row, isEqual) as typeof Row;
