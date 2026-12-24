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
import { memo, MouseEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useColorScheme } from '$app/common/colors';
import { DataTableColumns } from '../DataTable';
import { Dropdown } from '../dropdown/Dropdown';
import { Checkbox } from '../forms';
import { Td, Tr } from '../tables';
import { DataTableRowActions } from './DataTableRowActions';

export type DataTableRowColumn = DataTableColumns[number] & {
  isClickable: boolean;
};

interface CellsProps {
  resource: any;
  columns: DataTableRowColumn[];
  resizable: string;
  tdClassName?: string;
  withoutTdPadding?: boolean;
  withVerticalPadding: boolean;
  withResourcefulActions: boolean;
  onClick: (resource: any) => void;
}

function Cells(props: CellsProps) {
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
          {column.format
            ? column.format(resource[column.id], resource)
            : resource[column.id]}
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

const MemoizedCells = memo(Cells);

interface Props extends CellsProps {
  isSelected: boolean;
  withCheckbox: boolean;
  onSelect: (id: string) => void;
}

function Row(props: Props) {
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

export const DataTableRow = memo(Row);
