/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { AxiosError } from 'axios';
import dayjs from 'dayjs';
import { Dispatch, SetStateAction, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useColorScheme } from '$app/common/colors';
import { blankLineItem } from '$app/common/constants/blank-line-item';
import { endpoint } from '$app/common/helpers';
import { request } from '$app/common/helpers/request';
import { toast } from '$app/common/helpers/toast/toast';
import { useFormatMoney } from '$app/common/hooks/money/useFormatMoney';
import { useCurrentCompany } from '$app/common/hooks/useCurrentCompany';
import { $refetch } from '$app/common/hooks/useRefetch';
import { Client } from '$app/common/interfaces/client';
import { Expense } from '$app/common/interfaces/expense';
import { ExpenseCategory } from '$app/common/interfaces/expense-category';
import { GenericSingleResourceResponse } from '$app/common/interfaces/generic-api-response';
import { Invoice } from '$app/common/interfaces/invoice';
import { InvoiceItem } from '$app/common/interfaces/invoice-item';
import { ValidationBag } from '$app/common/interfaces/validation-bag';
import { ExpenseCategorySelector } from '$app/components/expense-categories/ExpenseCategorySelector';
import { Button, InputField } from '$app/components/forms';
import { NumberInputField } from '$app/components/forms/NumberInputField';
import { Modal } from '$app/components/Modal';
import { VendorSelector } from '$app/components/vendors/VendorSelector';
import {
  ExpenseMarkup,
  useExpensePrice,
} from '$app/pages/expenses/common/hooks/useExpensePrice';
import { ExpenseReceipts } from './ExpenseReceipts';

interface Props {
  visible: boolean;
  invoice: Invoice;
  client: Client | undefined;
  lineItem: InvoiceItem | undefined;
  onSave: (lineItem: InvoiceItem) => unknown;
  onClose: () => unknown;
}

interface FormProps extends Omit<Props, 'visible'> {
  isFormBusy: boolean;
  setIsFormBusy: Dispatch<SetStateAction<boolean>>;
}

function CreateExpenseForm(props: FormProps) {
  const [t] = useTranslation();

  const {
    invoice,
    client,
    lineItem,
    onSave,
    onClose,
    isFormBusy,
    setIsFormBusy,
  } = props;

  const colors = useColorScheme();
  const company = useCurrentCompany();
  const formatMoney = useFormatMoney();
  const { defaultMarkup, getCost, getPrice } = useExpensePrice();

  const [amount, setAmount] = useState<number>(0);
  const [vendorId, setVendorId] = useState<string>('');
  const [category, setCategory] = useState<ExpenseCategory>();
  const [description, setDescription] = useState<string>(
    lineItem?.notes || lineItem?.product_key || ''
  );
  const [receipts, setReceipts] = useState<File[]>([]);
  const [markup, setMarkup] = useState<ExpenseMarkup>(defaultMarkup);

  const [errors, setErrors] = useState<ValidationBag>();

  const currencyId =
    client?.settings.currency_id || company.settings.currency_id;

  const cost = getCost(amount, currencyId);
  const price = getPrice(cost, markup);

  const uploadReceipts = (expenseId: string) => {
    if (!receipts.length) {
      return Promise.resolve();
    }

    const formData = new FormData();

    formData.append('_method', 'PUT');

    receipts.forEach((receipt) => formData.append('documents[]', receipt));

    return request(
      'POST',
      endpoint('/api/v1/expenses/:id/upload', { id: expenseId }),
      formData,
      { headers: { 'Content-Type': 'multipart/form-data' } }
    );
  };

  const handleSave = () => {
    if (isFormBusy) {
      return;
    }

    toast.processing();
    setErrors(undefined);
    setIsFormBusy(true);

    request('POST', endpoint('/api/v1/expenses'), {
      ...cost,
      client_id: invoice.client_id,
      project_id: invoice.project_id,
      vendor_id: vendorId,
      category_id: category?.id ?? '',
      public_notes: description,
      should_be_invoiced: true,
      payment_date: company.mark_expenses_paid
        ? dayjs().format('YYYY-MM-DD')
        : '',
      invoice_documents: company.invoice_expense_documents,
      calculate_tax_by_amount: company.calculate_expense_tax_by_amount,
      uses_inclusive_taxes: company.expense_inclusive_taxes,
    })
      .then((response: GenericSingleResourceResponse<Expense>) => {
        const expenseId = response.data.data.id;

        const newLineItem = {
          ...blankLineItem(),
          product_key: category?.name ?? '',
          notes: description,
          cost: price,
          quantity: 1,
        };

        onSave({ ...(lineItem ?? newLineItem), expense_id: expenseId });
        onClose();

        uploadReceipts(expenseId)
          .then(() => toast.success('created_expense'))
          .catch((error: AxiosError) => console.error(error))
          .finally(() => $refetch(['expenses']));
      })
      .catch((error: AxiosError<ValidationBag>) => {
        if (error.response?.status === 422) {
          setErrors(error.response.data);
          toast.dismiss();
        }
      })
      .finally(() => setIsFormBusy(false));
  };

  return (
    <>
      <NumberInputField
        id="expense_amount"
        label={t('amount_paid')}
        value={amount}
        onValueChange={(value) => setAmount(parseFloat(value))}
        errorMessage={errors?.errors.amount}
      />

      <VendorSelector
        inputLabel={t('vendor')}
        value={vendorId}
        onChange={(vendor) => setVendorId(vendor.id)}
        onClearButtonClick={() => setVendorId('')}
        errorMessage={errors?.errors.vendor_id}
      />

      <ExpenseCategorySelector
        inputLabel={t('category')}
        value={category?.id ?? ''}
        onChange={(expenseCategory) => setCategory(expenseCategory)}
        onClearButtonClick={() => setCategory(undefined)}
        errorMessage={errors?.errors.category_id}
      />

      <InputField
        id="expense_description"
        element="textarea"
        label={t('description')}
        value={description}
        onValueChange={(value) => setDescription(value)}
        textareaRows={3}
        errorMessage={errors?.errors.public_notes}
      />

      <ExpenseReceipts receipts={receipts} onChange={setReceipts} />

      {!lineItem && (
        <>
          <div className="grid grid-cols-2 gap-x-4">
            <NumberInputField
              id="expense_markup"
              label={`${t('markup')} (%)`}
              value={markup.percent}
              onValueChange={(value) =>
                setMarkup((current) => ({
                  ...current,
                  percent: parseFloat(value),
                }))
              }
            />

            <NumberInputField
              id="expense_minimum_markup"
              label={t('minimum_markup')}
              value={markup.minimum}
              onValueChange={(value) =>
                setMarkup((current) => ({
                  ...current,
                  minimum: parseFloat(value),
                }))
              }
            />
          </div>

          <div
            className="flex items-center justify-between border-t border-dashed pt-4 text-sm font-medium"
            style={{ borderColor: colors.$20 }}
          >
            <span style={{ color: colors.$22 }}>{t('price')}</span>

            <span style={{ color: colors.$3 }}>
              {formatMoney(price, client?.country_id, currencyId)}
            </span>
          </div>
        </>
      )}

      <div className="flex justify-end gap-x-4">
        <Button
          behavior="button"
          type="secondary"
          onClick={onClose}
          disabled={isFormBusy}
          disableWithoutIcon
        >
          {t('cancel')}
        </Button>

        <Button
          behavior="button"
          onClick={handleSave}
          disabled={isFormBusy}
          disableWithoutIcon
        >
          {t('save')}
        </Button>
      </div>
    </>
  );
}

export function CreateExpenseModal(props: Props) {
  const [t] = useTranslation();

  const { visible, ...formProps } = props;

  const [isFormBusy, setIsFormBusy] = useState<boolean>(false);

  return (
    <Modal
      title={t('create_expense')}
      size="small"
      visible={visible}
      onClose={props.onClose}
      disableClosing={isFormBusy}
      overflowVisible
    >
      <CreateExpenseForm
        {...formProps}
        isFormBusy={isFormBusy}
        setIsFormBusy={setIsFormBusy}
      />
    </Modal>
  );
}
