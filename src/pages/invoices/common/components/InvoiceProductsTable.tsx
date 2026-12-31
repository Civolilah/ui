/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { useAtom } from 'jotai';
import { ComponentProps, useEffect, useState } from 'react';
import { toast } from '$app/common/helpers/toast/toast';
import { Client } from '$app/common/interfaces/client';
import { InvoiceItem } from '$app/common/interfaces/invoice-item';
import { invoiceAtom } from '../atoms';
import { useShowCreateExpense } from '../hooks/useShowCreateExpense';
import { CreateExpenseModal } from './CreateExpenseModal';
import { ProductsTable } from './ProductsTable';

interface Props extends ComponentProps<typeof ProductsTable> {
  client: Client | undefined;
}

export function InvoiceProductsTable(props: Props) {
  const { client, ...tableProps } = props;

  const [invoice, setInvoice] = useAtom(invoiceAtom);

  const showCreateExpense = useShowCreateExpense(invoice);

  const [isModalVisible, setIsModalVisible] = useState<boolean>(false);
  const [expenseLineItem, setExpenseLineItem] = useState<InvoiceItem>();
  const [addedIds, setAddedIds] = useState<InvoiceItem['_id'][]>([]);
  const [linkedIds, setLinkedIds] = useState<InvoiceItem['_id'][]>([]);

  const handleCreateExpenseClick = (lineItem?: InvoiceItem) => {
    if (!invoice?.client_id) {
      toast.error('no_client_selected');

      return;
    }

    setExpenseLineItem(lineItem);
    setIsModalVisible(true);
  };

  const handleSave = (lineItem: InvoiceItem) => {
    if (expenseLineItem) {
      setLinkedIds((current) => [...current, lineItem._id]);
    } else {
      setAddedIds((current) => [...current, lineItem._id]);
    }

    setInvoice(
      (current) =>
        current && {
          ...current,
          line_items: expenseLineItem
            ? current.line_items.map((item) =>
                item._id === lineItem._id
                  ? { ...item, expense_id: lineItem.expense_id }
                  : item
              )
            : [...current.line_items, lineItem],
        }
    );
  };

  useEffect(() => {
    if (!addedIds.length && !linkedIds.length) {
      return;
    }

    setAddedIds([]);
    setLinkedIds([]);

    setInvoice(
      (current) =>
        current && {
          ...current,
          line_items: current.line_items
            .filter(({ _id }) => !addedIds.includes(_id))
            .map((item) =>
              linkedIds.includes(item._id)
                ? { ...item, expense_id: undefined }
                : item
            ),
        }
    );
  }, [invoice?.client_id]);

  return (
    <>
      <ProductsTable
        {...tableProps}
        onCreateExpenseClick={
          showCreateExpense ? handleCreateExpenseClick : undefined
        }
      />

      {invoice && (
        <CreateExpenseModal
          visible={isModalVisible}
          invoice={invoice}
          client={client}
          lineItem={expenseLineItem}
          onSave={handleSave}
          onClose={() => setIsModalVisible(false)}
        />
      )}
    </>
  );
}
