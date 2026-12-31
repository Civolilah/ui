/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { useDropzone } from 'react-dropzone';
import { useTranslation } from 'react-i18next';
import styled from 'styled-components';
import { useColorScheme } from '$app/common/colors';
import { enterprisePlan } from '$app/common/guards/guards/enterprise-plan';
import { isHosted } from '$app/common/helpers';
import { InputLabel, Link } from '$app/components/forms';
import { CircleXMark } from '$app/components/icons/CircleXMark';
import { CloudUpload } from '$app/components/icons/CloudUpload';

const Box = styled.div`
  border-color: ${(props) => props.theme.borderColor};
  &:hover {
    border-color: ${(props) => props.theme.hoverBorderColor};
  }
`;

interface Props {
  receipts: File[];
  onChange: (receipts: File[]) => unknown;
}

export function ExpenseReceipts(props: Props) {
  const [t] = useTranslation();

  const { receipts, onChange } = props;

  const colors = useColorScheme();

  const isUploadDisabled = !enterprisePlan() && isHosted();

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop: (files) => onChange([...receipts, ...files]),
  });

  if (isUploadDisabled) {
    return (
      <div>
        <InputLabel className="mb-1">{t('receipt')}</InputLabel>

        <div className="flex flex-wrap gap-x-2">
          <span style={{ color: colors.$17 }}>
            {t('upgrade_to_upload_images')}
          </span>

          <Link to="/settings/account_management">{t('plan_change')}</Link>
        </div>
      </div>
    );
  }

  return (
    <div>
      <InputLabel className="mb-1">{t('receipt')}</InputLabel>

      <div {...getRootProps()}>
        <Box
          className="flex items-center justify-center space-x-3 border-2 border-dashed rounded-md px-3 py-4 cursor-pointer"
          theme={{
            borderColor: colors.$21,
            hoverBorderColor: colors.$17,
          }}
        >
          <input {...getInputProps()} />

          <CloudUpload size="1.3rem" color={colors.$3} />

          <span className="text-sm font-medium" style={{ color: colors.$3 }}>
            {isDragActive ? t('drop_file_here') : t('dropzone_default_message')}
          </span>
        </Box>
      </div>

      {receipts.map((receipt, index) => (
        <div
          key={`${receipt.name}${index}`}
          className="flex items-center justify-between space-x-3 pt-2"
        >
          <span className="text-sm truncate" style={{ color: colors.$3 }}>
            {receipt.name}
          </span>

          <button
            type="button"
            onClick={() =>
              onChange(
                receipts.filter((_, receiptIndex) => receiptIndex !== index)
              )
            }
          >
            <CircleXMark
              color={colors.$16}
              hoverColor={colors.$3}
              borderColor={colors.$5}
              hoverBorderColor={colors.$17}
              size="1.6rem"
            />
          </button>
        </div>
      ))}
    </div>
  );
}
