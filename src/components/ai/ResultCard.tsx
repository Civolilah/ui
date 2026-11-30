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
import { LuArrowRight, LuCheck, LuX } from 'react-icons/lu';
import { useColorScheme } from '$app/common/colors';
import { trans } from '$app/common/helpers';
import { route } from '$app/common/helpers/route';
import { useInvoiceEditorPaths } from '$app/common/hooks/useInvoiceEditor';
import { usePreventNavigation } from '$app/common/hooks/usePreventNavigation';
import { RefetchKey } from '$app/common/hooks/useRefetch';
import { AiCreated, AiResult } from '$app/common/interfaces/ai';
import { Button } from '$app/components/forms';
import { Icon } from '$app/components/icons/Icon';
import { useAiAssistant } from './common/hooks';

interface Props {
  result: AiResult;
}

export function ResultCard({ result }: Props) {
  const [t] = useTranslation();
  const colors = useColorScheme();
  const invoicePaths = useInvoiceEditorPaths();
  const preventNavigation = usePreventNavigation();
  const { reveal } = useAiAssistant();

  const paths: Partial<Record<RefetchKey, string>> = {
    invoices: invoicePaths.edit,
  };

  const view = ({ entity, id }: AiCreated) => {
    preventNavigation({
      url: route(paths[entity] ?? `/${entity}/:id/edit`, { id }),
      fn: reveal,
    });
  };

  return (
    <div className="space-y-3 text-sm">
      {result.created.map((created) => (
        <div
          key={created.id}
          className="flex items-center gap-3 rounded-2xl border border-green-500/30 bg-green-500/10 p-4"
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-green-500">
            <Icon element={LuCheck} size={20} color="#ffffff" />
          </div>

          <div className="min-w-0 flex-1">
            <div className="font-medium">
              {trans('ai_created', { label: created.label })}
            </div>

            {created.detail && (
              <div className="truncate text-xs" style={{ color: colors.$22 }}>
                {created.detail}
              </div>
            )}
          </div>

          <Button behavior="button" onClick={() => view(created)}>
            <span>{t('view')}</span>
            <Icon element={LuArrowRight} size={16} color={colors.$1} />
          </Button>
        </div>
      ))}

      {result.failed.map((failure, index) => (
        <div
          key={index}
          className="flex items-start gap-3 rounded-2xl border border-red-500/30 bg-red-500/10 p-4"
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red-500">
            <Icon element={LuX} size={20} color="#ffffff" />
          </div>

          <div className="min-w-0 flex-1">
            <div className="font-medium">
              {trans('ai_not_created', { label: failure.label })}
            </div>

            <div className="break-words text-xs" style={{ color: colors.$22 }}>
              {failure.message}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
