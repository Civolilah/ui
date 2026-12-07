/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { useAtomValue } from 'jotai';
import { useTranslation } from 'react-i18next';
import { useColorScheme } from '$app/common/colors';
import { trans } from '$app/common/helpers';
import { useCompanyChanges } from '$app/common/hooks/useCompanyChanges';
import { useCurrentSettingsLevel } from '$app/common/hooks/useCurrentSettingsLevel';
import { useDisableSettingsField } from '$app/common/hooks/useDisableSettingsField';
import { Element } from '$app/components/cards';
import { Divider } from '$app/components/cards/Divider';
import { InputField } from '$app/components/forms';
import Toggle from '$app/components/forms/Toggle';
import { PropertyCheckbox } from '$app/components/PropertyCheckbox';
import { SettingsLabel } from '$app/components/SettingsLabel';
import { companySettingsErrorsAtom } from '../../common/atoms';
import { useHandleCurrentCompanyChangeProperty } from '../../common/hooks/useHandleCurrentCompanyChange';
import { Variable } from '../../templates-and-reminders/common/components/Variable';

type FileNamePatternKey =
  | 'invoice_filename_pattern'
  | 'quote_filename_pattern'
  | 'credit_filename_pattern'
  | 'purchase_order_filename_pattern';

const PATTERN_KEYS: FileNamePatternKey[] = [
  'invoice_filename_pattern',
  'quote_filename_pattern',
  'credit_filename_pattern',
  'purchase_order_filename_pattern',
];

const VARIABLE_GROUPS = [
  {
    key: 'document',
    variables: ['$number', '$entity', '$date', '$due_date'],
  },
  {
    key: 'client',
    variables: [
      '$po_number',
      '$client.name',
      '$client.number',
      '$client.id_number',
      '$client.custom1',
      '$client.custom2',
      '$client.custom3',
      '$client.custom4',
    ],
  },
  {
    key: 'vendor',
    variables: [
      '$vendor.name',
      '$vendor.number',
      '$vendor.id_number',
      '$vendor.custom1',
      '$vendor.custom2',
      '$vendor.custom3',
      '$vendor.custom4',
    ],
  },
  {
    key: 'contact',
    variables: ['$contact.first_name', '$contact.last_name'],
  },
  {
    key: 'company',
    variables: ['$company.name'],
  },
];

export function FileNames() {
  const [t] = useTranslation();

  const colors = useColorScheme();
  const companyChanges = useCompanyChanges();
  const { isCompanySettingsActive } = useCurrentSettingsLevel();

  const disableSettingsField = useDisableSettingsField();

  const errors = useAtomValue(companySettingsErrorsAtom);

  const handleChange = useHandleCurrentCompanyChangeProperty();

  const patternKeys = PATTERN_KEYS.filter(
    (patternKey) =>
      isCompanySettingsActive ||
      patternKey !== 'purchase_order_filename_pattern'
  );

  const variableGroups = VARIABLE_GROUPS.filter(
    ({ key }) => isCompanySettingsActive || key !== 'vendor'
  );

  return (
    <>
      <div className="px-5 sm:px-6 pb-2 text-sm" style={{ color: colors.$22 }}>
        {t('file_names_help')}{' '}
        {trans('file_name_number_required', { variable: '$number' })}
      </div>

      {patternKeys.map((patternKey) => (
        <Element
          key={patternKey}
          leftSide={
            <PropertyCheckbox
              propertyKey={patternKey}
              labelElement={<SettingsLabel label={t(patternKey)} />}
            />
          }
        >
          <InputField
            value={companyChanges?.settings?.[patternKey] || ''}
            onValueChange={(value) =>
              handleChange(`settings.${patternKey}`, value)
            }
            disabled={disableSettingsField(patternKey)}
            errorMessage={errors?.errors[`settings.${patternKey}`]}
          />
        </Element>
      ))}

      <Element
        leftSide={
          <PropertyCheckbox
            propertyKey="filename_slug"
            labelElement={
              <SettingsLabel
                label={t('filename_slug')}
                helpLabel={t('filename_slug_unset_help')}
              />
            }
            defaultValue={false}
          />
        }
      >
        <Toggle
          onChange={(value: boolean) =>
            handleChange('settings.filename_slug', value)
          }
          checked={Boolean(companyChanges?.settings?.filename_slug)}
          disabled={disableSettingsField('filename_slug')}
        />
      </Element>

      <div className="px-4 sm:px-6 py-4">
        <Divider
          className="border-dashed"
          borderColor={colors.$20}
          withoutPadding
        />
      </div>

      {variableGroups.map(({ key, variables }) => (
        <Element key={key} leftSide={t(key)} className="flex-wrap">
          <div className="flex flex-wrap">
            {variables.map((variable) => (
              <Variable key={variable}>{variable}</Variable>
            ))}
          </div>
        </Element>
      ))}
    </>
  );
}
