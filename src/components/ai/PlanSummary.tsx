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
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LuAlertTriangle, LuCheck, LuFileText, LuPencil } from 'react-icons/lu';
import { useColorScheme } from '$app/common/colors';
import { useAccentColor } from '$app/common/hooks/useAccentColor';
import { Button } from '$app/components/forms';
import { Icon } from '$app/components/icons/Icon';
import { AiPlanEntry, useAiAssistant } from './common/hooks';
import { FieldInput } from './FieldInput';
import { IconButton } from './IconButton';
import { OpenInEditor } from './OpenInEditor';
import { PlanStatus } from './PlanStatus';

interface Props {
  plan: AiPlanEntry;
  isActive: boolean;
}

export function PlanSummary({ plan, isActive }: Props) {
  const [t] = useTranslation();
  const colors = useColorScheme();
  const accentColor = useAccentColor();
  const { edit, confirm, cancel, isBusy } = useAiAssistant();

  const [isEditing, setIsEditing] = useState(false);

  const isEditable = isActive && plan.editable;
  const showsInputs = isEditable && isEditing;

  const fields = plan.summary.fields.filter(
    (field) => field.text || (showsInputs && field.input)
  );

  return (
    <div
      className="overflow-hidden rounded-2xl border text-sm shadow-sm"
      style={{ borderColor: colors.$24, backgroundColor: colors.$1 }}
    >
      <div className="flex items-center gap-3 py-2 pl-4 pr-2">
        <div
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
          style={{ backgroundColor: `${accentColor}1a` }}
        >
          <Icon element={LuFileText} size={18} color={accentColor} />
        </div>

        <span className="min-w-0 flex-1 truncate font-medium">
          {plan.summary.title}
        </span>

        <PlanStatus plan={plan} isActive={isActive} />

        {isEditable && (
          <IconButton
            icon={isEditing ? LuCheck : LuPencil}
            title={t(isEditing ? 'done' : 'edit')}
            onClick={() => setIsEditing(!isEditing)}
          />
        )}
      </div>

      <div
        className="space-y-2 border-t px-4 py-3"
        style={{ borderColor: colors.$24 }}
      >
        {fields.map((field) => (
          <div key={field.key} className="grid grid-cols-5 items-center gap-2">
            <span className="col-span-2" style={{ color: colors.$22 }}>
              {field.label}
            </span>

            <div className="col-span-3 min-w-0 break-words">
              {showsInputs && field.input ? (
                <FieldInput
                  input={field.input}
                  value={field.value}
                  options={field.options}
                  onChange={(value) => edit(plan, field.key, value)}
                />
              ) : (
                field.text
              )}
            </div>
          </div>
        ))}
      </div>

      {plan.summary.items && (
        <div className="border-t" style={{ borderColor: colors.$24 }}>
          {plan.summary.items.map((item, index) => (
            <div
              key={index}
              className="flex items-start justify-between gap-4 px-4 py-2.5"
            >
              <div className="min-w-0">
                <div className="break-words">{item.label}</div>

                <div className="text-xs" style={{ color: colors.$22 }}>
                  {item.detail}
                </div>
              </div>

              <span className="shrink-0">{item.value}</span>
            </div>
          ))}

          {!plan.summary.items.length && (
            <div className="px-4 py-2.5" style={{ color: colors.$22 }}>
              {t('no_items')}
            </div>
          )}
        </div>
      )}

      {plan.summary.totals && (
        <div
          className="space-y-1 border-t px-4 py-3"
          style={{ borderColor: colors.$24 }}
        >
          {plan.summary.totals.map((total, index, totals) => (
            <div
              key={total.key}
              className={classNames('flex justify-between gap-4', {
                'text-base font-semibold': index === totals.length - 1,
              })}
            >
              <span>{total.label}</span>
              <span>{total.text}</span>
            </div>
          ))}
        </div>
      )}

      {plan.warnings.map((warning) => (
        <div
          key={warning}
          className="flex items-start gap-2 border-t bg-amber-500/10 px-4 py-3"
          style={{ borderColor: colors.$24 }}
        >
          <Icon element={LuAlertTriangle} size={16} color="#d97706" />

          <span>{warning}</span>
        </div>
      ))}

      {isEditable && !isEditing && (
        <div
          className="flex items-center gap-2 border-t px-4 py-3"
          style={{ borderColor: colors.$24 }}
        >
          <OpenInEditor plan={plan} disabled={isBusy} />

          <div className="ml-auto flex gap-2">
            <Button
              type="secondary"
              behavior="button"
              onClick={() => cancel(plan)}
              disabled={isBusy}
              disableWithoutIcon
            >
              {t('cancel')}
            </Button>

            <Button
              behavior="button"
              onClick={() => confirm(plan)}
              disabled={isBusy}
              disableWithoutIcon
            >
              {t('confirm')}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
