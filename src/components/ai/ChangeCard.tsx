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
import { IconType } from 'react-icons';
import {
  LuAlertTriangle,
  LuBriefcase,
  LuCheck,
  LuClock,
  LuCreditCard,
  LuFileText,
  LuPackage,
  LuPencil,
  LuReceipt,
  LuUser,
} from 'react-icons/lu';
import { useColorScheme } from '$app/common/colors';
import { useAccentColor } from '$app/common/hooks/useAccentColor';
import { AiChange, AiRecordType } from '$app/common/interfaces/ai';
import { Button } from '$app/components/forms';
import { Icon } from '$app/components/icons/Icon';
import { ChangeItem } from './ChangeItem';
import { ChangeStatus } from './ChangeStatus';
import { cancel, confirm, edit } from './common/assistant';
import { useAiAssistant } from './common/hooks';
import { FieldInput } from './FieldInput';
import { IconButton } from './IconButton';
import { OpenInEditor } from './OpenInEditor';
import { Panel } from './Panel';

interface Props {
  change: AiChange;
}

const ICONS: Partial<Record<AiRecordType, IconType>> = {
  client: LuUser,
  vendor: LuUser,
  payment: LuCreditCard,
  product: LuPackage,
  expense: LuReceipt,
  project: LuBriefcase,
  task: LuClock,
};

export function ChangeCard({ change }: Props) {
  const [t] = useTranslation();
  const colors = useColorScheme();
  const accentColor = useAccentColor();
  const { isBusy } = useAiAssistant();

  const [isEditing, setIsEditing] = useState(false);

  const { card, status } = change;
  const isReady = status === 'ready';
  const showsInputs = isReady && isEditing;
  const canEdit = isReady && card.fields.some((field) => field.input);

  const fields = card.fields.filter(
    (field) => field.text || (showsInputs && field.input)
  );

  return (
    <Panel>
      <div
        className={classNames(
          'flex items-center gap-3 py-3 pl-4',
          canEdit ? 'pr-2' : 'pr-4'
        )}
      >
        <div
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
          style={{ backgroundColor: `${accentColor}1a` }}
        >
          <Icon
            element={ICONS[card.type] ?? LuFileText}
            size={18}
            color={accentColor}
          />
        </div>

        <span className="min-w-0 flex-1 break-words font-medium">
          {card.title}
        </span>

        <ChangeStatus status={status} />

        {canEdit && (
          <IconButton
            icon={isEditing ? LuCheck : LuPencil}
            title={t(isEditing ? 'done' : 'edit')}
            onClick={() => setIsEditing(!isEditing)}
          />
        )}
      </div>

      <div className="px-4 pb-3 text-xs" style={{ color: colors.$22 }}>
        {card.effect}
      </div>

      {fields.length > 0 && (
        <div
          className="space-y-2 border-t px-4 py-3"
          style={{ borderColor: colors.$24 }}
        >
          {fields.map((field) => (
            <div
              key={field.key}
              className="grid grid-cols-5 items-center gap-2"
            >
              <span className="col-span-2" style={{ color: colors.$22 }}>
                {field.label}
              </span>

              <div className="col-span-3 min-w-0 whitespace-pre-line break-words">
                {showsInputs && field.input ? (
                  <FieldInput
                    input={field.input}
                    value={field.value ?? ''}
                    options={field.options}
                    disabled={isBusy}
                    onChange={(value) => edit(change, field.key, value)}
                  />
                ) : (
                  field.text
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {Boolean(card.items?.length) && (
        <div
          className="max-h-80 overflow-y-auto border-t py-1"
          style={{ borderColor: colors.$24 }}
        >
          {card.items?.map((item, index) => (
            <ChangeItem key={index} item={item} />
          ))}
        </div>
      )}

      {Boolean(card.totals?.length) && (
        <div
          className="space-y-1 border-t px-4 py-3"
          style={{ borderColor: colors.$24 }}
        >
          {card.totals?.map((total, index, totals) => (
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

      {card.warnings.map((warning) => (
        <div
          key={warning}
          className="flex items-start gap-2 border-t bg-amber-500/10 px-4 py-3"
          style={{ borderColor: colors.$24 }}
        >
          <Icon
            element={LuAlertTriangle}
            size={16}
            color="#d97706"
            className="mt-0.5 shrink-0"
          />

          <span>{warning}</span>
        </div>
      ))}

      {isReady && !isEditing && (
        <div
          className="space-y-3 border-t px-4 py-3"
          style={{ borderColor: colors.$24 }}
        >
          <div className="text-xs" style={{ color: colors.$22 }}>
            {card.risk}
          </div>

          <div className="flex items-center gap-2">
            <OpenInEditor change={change} disabled={isBusy} />

            <div className="ml-auto flex gap-2">
              <Button
                type="secondary"
                behavior="button"
                onClick={() => cancel(change)}
                disabled={isBusy}
                disableWithoutIcon
              >
                {t('cancel')}
              </Button>

              <Button
                behavior="button"
                onClick={() => confirm(change)}
                disabled={isBusy}
                disableWithoutIcon
              >
                {t('confirm')}
              </Button>
            </div>
          </div>
        </div>
      )}
    </Panel>
  );
}
