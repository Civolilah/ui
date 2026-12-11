/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { useTranslation } from 'react-i18next';
import { useOutletContext } from 'react-router-dom';
import { useColorScheme } from '$app/common/colors';
import { useAdmin } from '$app/common/hooks/permissions/useHasPermission';
import { useLanguages } from '$app/common/hooks/useLanguages';
import { Vendor } from '$app/common/interfaces/vendor';
import { CurrencySelector } from '$app/components/CurrencySelector';
import { Card, Element } from '$app/components/cards';
import { Link } from '$app/components/forms';
import { MarkdownEditor } from '$app/components/forms/MarkdownEditor';
import { LanguageSelector } from '$app/components/LanguageSelector';
import { VendorContext } from '../../edit/Edit';

export default function Settings() {
  const [t] = useTranslation();

  const context: VendorContext = useOutletContext();
  const { vendor, setVendor, errors } = context;

  const colors = useColorScheme();
  const languages = useLanguages();
  const { isAdmin, isOwner } = useAdmin();

  const handleChange = (property: keyof Vendor, value: unknown) => {
    setVendor((current) => current && { ...current, [property]: value });
  };

  return (
    <div className="grid grid-cols-12 gap-4">
      <Card
        title={t('settings')}
        className="col-span-12 lg:col-span-6 h-max shadow-sm"
        style={{ borderColor: colors.$24 }}
        headerStyle={{ borderColor: colors.$20 }}
      >
        <Element leftSide={t('currency')}>
          <CurrencySelector
            value={vendor?.currency_id || ''}
            onChange={(value) => handleChange('currency_id', parseInt(value))}
            errorMessage={errors?.errors.currency_id}
          />
        </Element>

        {languages.length > 1 && (
          <Element leftSide={t('language')}>
            <LanguageSelector
              value={vendor?.language_id || ''}
              onChange={(value) => handleChange('language_id', value)}
              errorMessage={errors?.errors.language_id}
              dismissable
            />
          </Element>
        )}

        {(isAdmin || isOwner) && (
          <Element leftSide={t('custom_fields')}>
            <Link to="/settings/custom_fields/vendors" className="capitalize">
              {t('click_here')}
            </Link>
          </Element>
        )}
      </Card>

      <Card
        title={t('notes')}
        className="col-span-12 shadow-sm"
        style={{ borderColor: colors.$24 }}
        headerStyle={{ borderColor: colors.$20 }}
      >
        <Element leftSide={t('public_notes')}>
          <MarkdownEditor
            value={vendor?.public_notes}
            onChange={(value) => handleChange('public_notes', value)}
          />
        </Element>

        <Element leftSide={t('private_notes')}>
          <MarkdownEditor
            value={vendor?.private_notes}
            onChange={(value) => handleChange('private_notes', value)}
          />
        </Element>
      </Card>
    </div>
  );
}
