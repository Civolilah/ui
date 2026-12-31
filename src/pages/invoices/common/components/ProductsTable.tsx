/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { DragDropContext, Draggable, Droppable } from '@hello-pangea/dnd';
import classNames from 'classnames';
import { atom, useSetAtom } from 'jotai';
import { Fragment } from 'react';
import { AlignJustify, Plus, Trash2 } from 'react-feather';
import { useTranslation } from 'react-i18next';
import { useColorScheme } from '$app/common/colors';
import { Invoice } from '$app/common/interfaces/invoice';
import { InvoiceItem } from '$app/common/interfaces/invoice-item';
import { PurchaseOrder } from '$app/common/interfaces/purchase-order';
import { RecurringInvoice } from '$app/common/interfaces/recurring-invoice';
import Toggle from '$app/components/forms/Toggle';
import { Table, Tbody, Td, Th, Thead, Tr } from '$app/components/tables';
import { useThemeColorScheme } from '$app/pages/settings/user/components/StatusColorTheme';
import { resolveColumnWidth } from '../helpers/resolve-column-width';
import { useHandleSortingRows } from '../hooks/useHandleSortingRows';
import {
  isLineItemEmpty,
  useResolveInputField,
} from '../hooks/useResolveInputField';
import { useResolveTranslation } from '../hooks/useResolveTranslation';
import { CreateLineItemExpenseButton } from './CreateLineItemExpenseButton';

export type ProductTableResource = Invoice | RecurringInvoice | PurchaseOrder;
export type RelationType = 'client_id' | 'vendor_id';

export const isDeleteActionTriggeredAtom = atom<boolean | undefined>(undefined);

interface Props {
  type: 'product' | 'task';
  resource: ProductTableResource;
  items: InvoiceItem[];
  columns: string[];
  relationType: RelationType;
  onLineItemChange: (index: number, lineItem: InvoiceItem) => unknown;
  onSort: (lineItems: InvoiceItem[]) => unknown;
  onLineItemPropertyChange: (
    key: keyof InvoiceItem,
    value: unknown,
    index: number
  ) => unknown;
  onDeleteRowClick: (index: number) => unknown;
  onCreateItemClick: () => unknown;
  onCreateExpenseClick?: (lineItem?: InvoiceItem) => unknown;
  shouldCreateInitialLineItem?: boolean;
  withOptionalLines?: boolean;
  withExistingOptionalLines?: boolean;
}

export function ProductsTable(props: Props) {
  const [t] = useTranslation();
  const colors = useColorScheme();

  const themeColors = useThemeColorScheme();

  const { resource, items, columns, relationType } = props;

  const tagsColumn = props.type === 'task' ? '$task.tags' : '$product.tags';
  const withTags = columns.includes(tagsColumn);
  const tableColumns = columns.filter((column) => column !== tagsColumn);

  const setIsDeleteActionTriggered = useSetAtom(isDeleteActionTriggeredAtom);

  const resolveTranslation = useResolveTranslation({ type: props.type });

  const resolveInputField = useResolveInputField({
    type: props.type,
    resource: props.resource,
    onLineItemChange: props.onLineItemChange,
    onLineItemPropertyChange: props.onLineItemPropertyChange,
    relationType,
    createItem: props.onCreateItemClick,
    deleteLineItem: props.onDeleteRowClick,
    withTags,
    withOptionalLines: props.withOptionalLines,
  });

  const onDragEnd = useHandleSortingRows({
    resource: props.resource,
    onSort: props.onSort,
  });

  const isAnyLineItemEmpty = () => {
    return items.some((lineItem) => isLineItemEmpty(lineItem));
  };

  const getLineItemIndex = (lineItem: InvoiceItem) => {
    return resource.line_items.indexOf(lineItem);
  };

  const isOptionalColumnVisible =
    Boolean(props.withOptionalLines) ||
    Boolean(
      props.withExistingOptionalLines &&
        items.some((lineItem) => lineItem.is_optional)
    );

  // This portion of the code pertains to the automatic creation of line items.
  // Currently, we do not support this functionality, and we will comment it out until we begin providing support for it.

  /*useEffect(() => {
    if (
      (resource.client_id || resource.vendor_id) &&
      !resource.line_items.length &&
      (shouldCreateInitialLineItem ||
        typeof shouldCreateInitialLineItem === 'undefined') &&
      !isEditPage
    ) {
      props.onCreateItemClick();
    }
  }, [resource.client_id, resource.vendor_id]); */

  return (
    <Table>
      <Thead backgroundColor={themeColors.$5}>
        {tableColumns.map((column, index, { length }) => (
          <Fragment key={index}>
            {isOptionalColumnVisible && length - 1 === index && (
              <Th textColor={themeColors.$6}>{t('optional')}</Th>
            )}

            <Th textColor={themeColors.$6}>{resolveTranslation(column)}</Th>
          </Fragment>
        ))}
      </Thead>
      <DragDropContext onDragEnd={onDragEnd}>
        <Droppable droppableId="product-table">
          {(provided) => (
            <Tbody {...provided.droppableProps} innerRef={provided.innerRef}>
              {items.map((lineItem, index) => (
                <Draggable
                  key={getLineItemIndex(lineItem)}
                  draggableId={getLineItemIndex(lineItem).toString()}
                  index={getLineItemIndex(lineItem)}
                >
                  {(provided) => (
                    <Tr
                      innerRef={provided.innerRef}
                      key={getLineItemIndex(lineItem)}
                      id={`line-item-${getLineItemIndex(lineItem)}`}
                      tabIndex={index + 1}
                      {...provided.draggableProps}
                    >
                      {tableColumns.map((column, columnIndex, { length }) => (
                        <Fragment key={columnIndex}>
                          {isOptionalColumnVisible &&
                            length - 1 === columnIndex && (
                              <Td width="1%">
                                {(props.withOptionalLines ||
                                  lineItem.is_optional) && (
                                  <Toggle
                                    checked={Boolean(lineItem.is_optional)}
                                    onValueChange={(value) =>
                                      props.onLineItemPropertyChange(
                                        'is_optional',
                                        value,
                                        getLineItemIndex(lineItem)
                                      )
                                    }
                                  />
                                )}
                              </Td>
                            )}

                          <Td width={resolveColumnWidth(column)}>
                            {length - 1 !== columnIndex && (
                              <div
                                className={classNames({
                                  'flex justify-between items-center space-x-3':
                                    columnIndex === 0,
                                })}
                              >
                                {columnIndex === 0 ? (
                                  <button
                                    {...provided.dragHandleProps}
                                    onMouseEnter={(e) =>
                                      e.currentTarget.focus()
                                    }
                                  >
                                    <AlignJustify size={18} />
                                  </button>
                                ) : null}

                                {resolveInputField(
                                  column,
                                  getLineItemIndex(lineItem)
                                )}
                              </div>
                            )}

                            {length - 1 === columnIndex && (
                              <div className="flex justify-between items-center">
                                {resolveInputField(
                                  column,
                                  getLineItemIndex(lineItem)
                                )}

                                {props.onCreateExpenseClick && (
                                  <CreateLineItemExpenseButton
                                    lineItem={lineItem}
                                    onClick={props.onCreateExpenseClick}
                                  />
                                )}

                                {resource && (
                                  <button
                                    style={{ color: colors.$3 }}
                                    className="ml-2 text-gray-600 hover:text-red-600"
                                    onClick={() => {
                                      setIsDeleteActionTriggered(true);

                                      props.onDeleteRowClick(
                                        getLineItemIndex(lineItem)
                                      );
                                    }}
                                  >
                                    <Trash2 size={18} />
                                  </button>
                                )}
                              </div>
                            )}
                          </Td>
                        </Fragment>
                      ))}
                    </Tr>
                  )}
                </Draggable>
              ))}

              {provided.placeholder}

              <Tr className="bg-slate-100 hover:bg-slate-200">
                <Td colSpan={100}>
                  <div className="flex">
                    <button
                      onClick={() =>
                        !isAnyLineItemEmpty() && props.onCreateItemClick()
                      }
                      className={classNames(
                        'flex-auto py-2 inline-flex items-center space-x-2',
                        {
                          'justify-center': !props.onCreateExpenseClick,
                          'justify-end pr-3': props.onCreateExpenseClick,
                        }
                      )}
                    >
                      <Plus size={18} />
                      <span>
                        {props.type === 'product'
                          ? t('add_item')
                          : t('add_line')}
                      </span>
                    </button>

                    {props.onCreateExpenseClick && (
                      <button
                        onClick={() => props.onCreateExpenseClick?.()}
                        className="flex-auto py-2 pl-3 inline-flex items-center space-x-2"
                      >
                        <Plus size={18} />
                        <span>{t('create_expense')}</span>
                      </button>
                    )}
                  </div>
                </Td>
              </Tr>
            </Tbody>
          )}
        </Droppable>
      </DragDropContext>
    </Table>
  );
}
