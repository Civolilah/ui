/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LuPlus } from 'react-icons/lu';
import { useColorScheme } from '$app/common/colors';
import { useHasPermission } from '$app/common/hooks/permissions/useHasPermission';
import { AiQuestion } from '$app/common/interfaces/ai';
import { Icon } from '$app/components/icons/Icon';
import { ClientCreate } from '$app/pages/invoices/common/components/ClientCreate';
import { Bubble } from './Bubble';
import { Chip } from './Chip';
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

  return (
    <div className="space-y-2.5 text-sm">
      <Bubble>{question.text}</Bubble>

      {isActive && (
        <div className="flex flex-wrap gap-2">
          {question.options?.map((option) => (
            <Chip
              key={option.value}
              onClick={() => send(option.label, option.value)}
              disabled={isBusy}
            >
              {option.label}
            </Chip>
          ))}

          {question.input === 'client' && hasPermission('create_client') && (
            <Chip onClick={() => setIsCreatingClient(true)} disabled={isBusy}>
              <Icon element={LuPlus} size={14} color={colors.$3} />
              <span>{t('new_client')}</span>
            </Chip>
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
