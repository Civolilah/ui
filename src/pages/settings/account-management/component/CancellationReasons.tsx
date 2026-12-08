/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { Dispatch, SetStateAction } from 'react';
import { useTranslation } from 'react-i18next';
import { InputField, SelectField } from '$app/components/forms';

export interface CancellationFeedback {
  reason: string;
  details: Record<string, string>;
}

interface CancellationReason {
  label: string;
  placeholder?: string;
}

const CANCELLATION_REASONS: CancellationReason[] = [
  { label: 'cancellation_reason_business_closing' },
  { label: 'cancellation_reason_double_entry_accounting' },
  { label: 'cancellation_reason_too_expensive' },
  {
    label: 'cancellation_reason_missing_features',
    placeholder: 'cancellation_reason_features_prompt',
  },
  { label: 'cancellation_reason_too_hard' },
  {
    label: 'cancellation_reason_switching_tools',
    placeholder: 'cancellation_reason_tool_prompt',
  },
  { label: 'cancellation_reason_payment_issues' },
  { label: 'cancellation_reason_temporary_need' },
  {
    label: 'cancellation_reason_other',
    placeholder: 'cancellation_reason_other_prompt',
  },
];

interface Props {
  feedback: CancellationFeedback;
  setFeedback: Dispatch<SetStateAction<CancellationFeedback>>;
}

export function CancellationReasons(props: Props) {
  const [t] = useTranslation();

  const { feedback, setFeedback } = props;

  const { reason, details } = feedback;

  const detailsPlaceholder = CANCELLATION_REASONS.find(
    ({ label }) => label === reason
  )?.placeholder;

  return (
    <>
      <SelectField
        label={t('reason_for_canceling')}
        placeholder={t('select_option')}
        value={reason}
        onValueChange={(value) =>
          setFeedback((current) => ({ ...current, reason: value }))
        }
        customSelector
        searchable={false}
        maxMenuHeight={340}
      >
        {CANCELLATION_REASONS.map(({ label }) => (
          <option key={label} value={label}>
            {t(label)}
          </option>
        ))}
      </SelectField>

      {detailsPlaceholder && (
        <InputField
          key={reason}
          element="textarea"
          textareaRows={3}
          placeholder={t(detailsPlaceholder)}
          value={details[reason] || ''}
          onValueChange={(value) =>
            setFeedback((current) => ({
              ...current,
              details: { ...current.details, [reason]: value },
            }))
          }
        />
      )}
    </>
  );
}
