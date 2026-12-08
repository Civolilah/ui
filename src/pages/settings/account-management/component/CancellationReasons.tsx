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
import { useColorScheme } from '$app/common/colors';
import { InputField } from '$app/components/forms';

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

  const colors = useColorScheme();

  const getRadioBorderColor = (isSelected: boolean) => {
    if (colors.$0 === 'dark') {
      return 'white';
    }

    return isSelected ? '' : colors.$5;
  };

  return (
    <fieldset>
      <legend className="text-sm font-medium" style={{ color: colors.$22 }}>
        {t('reason_for_canceling')}
      </legend>

      <div className="flex flex-col space-y-3 mt-3">
        {CANCELLATION_REASONS.map(({ label, placeholder }) => (
          <div key={label}>
            <label className="flex items-start space-x-3 cursor-pointer">
              <input
                type="radio"
                name="cancellation_reason"
                value={label}
                checked={feedback.reason === label}
                onChange={() =>
                  setFeedback((current) => ({ ...current, reason: label }))
                }
                className="flex-shrink-0 mt-0.5 h-4 w-4 bg-transparent cursor-pointer focus:ring-0 focus:ring-offset-0"
                style={{
                  color: 'black',
                  borderColor: getRadioBorderColor(feedback.reason === label),
                }}
              />

              <span className="text-sm font-medium">{t(label)}</span>
            </label>

            {placeholder && feedback.reason === label && (
              <div className="ml-7 mt-2">
                <InputField
                  element="textarea"
                  textareaRows={3}
                  placeholder={t(placeholder)}
                  value={feedback.details[label] || ''}
                  onValueChange={(value) =>
                    setFeedback((current) => ({
                      ...current,
                      details: { ...current.details, [label]: value },
                    }))
                  }
                />
              </div>
            )}
          </div>
        ))}
      </div>
    </fieldset>
  );
}
