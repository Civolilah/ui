/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { useSetAtom } from 'jotai';
import { cloneDeep } from 'lodash';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { useInvoiceEditorPaths } from '$app/common/hooks/useInvoiceEditor';
import { usePreventNavigation } from '$app/common/hooks/usePreventNavigation';
import { AiChange } from '$app/common/interfaces/ai';
import { Button } from '$app/components/forms';
import { invoiceAtom } from '$app/pages/invoices/common/atoms';
import { openDraft } from './common/assistant';
import { handoffAtom, useAiAssistant } from './common/hooks';

interface Props {
  change: AiChange;
  disabled: boolean;
}

export function OpenInEditor({ change, disabled }: Props) {
  const [t] = useTranslation();
  const navigate = useNavigate();
  const setInvoice = useSetAtom(invoiceAtom);
  const setHandoff = useSetAtom(handoffAtom);
  const invoicePaths = useInvoiceEditorPaths();
  const preventNavigation = usePreventNavigation();
  const { reveal } = useAiAssistant();

  if (!change.card.hasDraft) {
    return null;
  }

  const open = () => {
    preventNavigation({
      fn: async () => {
        const draft = await openDraft(change);

        if (draft) {
          reveal();
          setHandoff({ changeId: change.id, path: invoicePaths.create });
          setInvoice(cloneDeep(draft));
          navigate(`${invoicePaths.create}?action=clone`);
        }
      },
    });
  };

  return (
    <Button
      type="secondary"
      behavior="button"
      onClick={open}
      disabled={disabled}
      disableWithoutIcon
    >
      {t('ai_open_in_editor')}
    </Button>
  );
}
