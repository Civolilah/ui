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
import { LuPlus } from 'react-icons/lu';
import { useColorScheme } from '$app/common/colors';
import { useHasPermission } from '$app/common/hooks/permissions/useHasPermission';
import { AiQuestion } from '$app/common/interfaces/ai';
import { Icon } from '$app/components/icons/Icon';
import { ClientCreate } from '$app/pages/invoices/common/components/ClientCreate';
import { useAiAssistant } from './common/hooks';
import { FieldInput } from './FieldInput';

interface Props {
  question: AiQuestion;
  isActive: boolean;
}

export function QuestionEntry({ question, isActive }: Props) {
  const [t] = useTranslation();
  const colors = useColorScheme();
  const hasPermission = useHasPermission();
  const { send, isBusy } = useAiAssistant();

  const [isCreatingClient, setIsCreatingClient] = useState(false);

  const chip = classNames(
    'flex items-center gap-1 rounded-full border px-3 py-1.5 disabled:cursor-not-allowed disabled:opacity-50',
    colors.$0 === 'dark' ? 'hover:bg-white/10' : 'hover:bg-black/5'
  );

  return (
    <div className="space-y-3 text-sm">
      <p className="leading-6">{question.text}</p>

      {isActive && (
        <div className="flex flex-wrap gap-2">
          {question.options?.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => send(option.label, option.value)}
              disabled={isBusy}
              className={chip}
              style={{ borderColor: colors.$24 }}
            >
              {option.label}
            </button>
          ))}

          {question.input === 'client' && hasPermission('create_client') && (
            <button
              type="button"
              onClick={() => setIsCreatingClient(true)}
              disabled={isBusy}
              className={chip}
              style={{ borderColor: colors.$24 }}
            >
              <Icon element={LuPlus} size={14} color={colors.$3} />
              <span>{t('new_client')}</span>
            </button>
          )}
        </div>
      )}

      {isActive && question.input === 'date' && (
        <FieldInput
          input="date"
          value=""
          disabled={isBusy}
          onChange={(value, label) => send(label, value)}
        />
      )}

      {isCreatingClient && (
        <ClientCreate
          isModalOpen
          setIsModalOpen={setIsCreatingClient}
          onClientCreated={(client) => send(client.display_name, client.id)}
        />
      )}
    </div>
  );
}
