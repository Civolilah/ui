/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { RefObject, useEffect, useRef } from 'react';
import { useHasPermission } from '$app/common/hooks/permissions/useHasPermission';
import { useCurrentCompany } from '$app/common/hooks/useCurrentCompany';
import { Client } from '$app/common/interfaces/client';
import { Task } from '$app/common/interfaces/task';
import { useClientQuery } from '$app/common/queries/clients';
import { useGroupSettingsQuery } from '$app/common/queries/group-settings';
import { sanitizeTaskDescription } from '../helpers/sanitize-description';

interface Params {
  task: Task;
  selectedClient: Client | undefined;
  enabled: boolean;
  inputRef: RefObject<HTMLTextAreaElement>;
  onChange: (description: string) => void;
}

export function useDefaultTaskDescription(params: Params) {
  const { task, selectedClient, enabled, inputRef, onChange } = params;

  const company = useCurrentCompany();
  const hasPermission = useHasPermission();

  const previousDefault = useRef<string | null>(task.description);

  const { data: groupSettings } = useGroupSettingsQuery({ perPage: 1000 });

  const isClientSelected =
    Boolean(task.client_id) && selectedClient?.id === task.client_id;

  const { data: fetchedClient } = useClientQuery({
    id: task.client_id,
    enabled:
      enabled &&
      Boolean(task.client_id) &&
      !isClientSelected &&
      (hasPermission('view_client') || hasPermission('edit_client')),
  });

  const client = isClientSelected ? selectedClient : fetchedClient;

  useEffect(() => {
    if (!enabled) {
      previousDefault.current = null;
      return;
    }

    const isDescriptionUntouched =
      task.description === previousDefault.current &&
      task.description === inputRef.current?.value;

    if (!isDescriptionUntouched) {
      return;
    }

    const currentClient = client?.id === task.client_id ? client : undefined;

    const group =
      currentClient?.group_settings ??
      groupSettings?.find(({ id }) => id === currentClient?.group_settings_id);

    const description = sanitizeTaskDescription(
      [
        currentClient?.settings?.default_task_description,
        group?.settings?.default_task_description,
        company?.settings?.default_task_description,
      ].find((value) => Boolean(value)) ?? ''
    );

    if (task.description !== description) {
      onChange(description);
    }

    previousDefault.current = description;
  }, [
    enabled,
    task.client_id,
    client,
    groupSettings,
    company?.settings?.default_task_description,
  ]);
}
