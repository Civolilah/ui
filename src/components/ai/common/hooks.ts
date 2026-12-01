/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { atom, useAtom, useAtomValue, useSetAtom } from 'jotai';
import { useEffect, useRef } from 'react';
import { v4 } from 'uuid';
import { useEnabled } from '$app/common/guards/guards/enabled';
import { useHasPermission } from '$app/common/hooks/permissions/useHasPermission';
import { $refetch } from '$app/common/hooks/useRefetch';
import {
  AiError,
  AiEvent,
  AiPlan,
  AiProgress,
  AiQuestion,
  AiReply,
  AiResult,
} from '$app/common/interfaces/ai';
import {
  access,
  cancelPlan,
  completePlan,
  confirmPlan,
  draftPlan,
  sendMessage,
  updatePlan,
  usage,
} from '$app/common/queries/ai';

export interface AiPlanEntry extends AiPlan {
  progress?: AiProgress;
}

interface AiMessage {
  type: 'message';
  text: string;
}

export type AiEntry = (
  | AiMessage
  | AiReply
  | AiQuestion
  | AiPlanEntry
  | AiResult
  | AiError
) & { id: string };

interface Assistant {
  conversationId: string;
  entries: AiEntry[];
  activity?: string;
  isOpen: boolean;
  isExpanded: boolean;
  isBusy: boolean;
  isMock: boolean;
}

const assistantAtom = atom<Assistant>({
  conversationId: v4(),
  entries: [],
  isOpen: false,
  isExpanded: false,
  isBusy: false,
  isMock: false,
});

interface Handoff {
  planId: string;
  path: string;
}

const handoffAtom = atom<Handoff | undefined>(undefined);

let queue = Promise.resolve();

const merge = (
  entries: AiEntry[],
  event: Exclude<AiEvent, { type: 'status' }> | AiMessage
): AiEntry[] => {
  if (event.type === 'progress') {
    return entries.map((entry) =>
      entry.type === 'plan' && entry.planId === event.planId
        ? { ...entry, progress: event }
        : entry
    );
  }

  if (
    event.type === 'result' &&
    !entries.some((entry) => entry.id === event.planId)
  ) {
    return entries;
  }

  if (event.type !== 'plan') {
    return [...entries, { ...event, id: v4() }];
  }

  const plan = { ...event, id: event.planId };

  if (event.status !== 'ready') {
    return entries.map((entry) => (entry.id === plan.id ? plan : entry));
  }

  return [...entries.filter((entry) => entry.id !== plan.id), plan];
};

export function useIsAiAvailable() {
  const hasPermission = useHasPermission();
  const enabled = useEnabled();

  return access().some(
    ({ permission, bitmask }) => hasPermission(permission) && enabled(bitmask)
  );
}

const useRun = () => {
  const setAssistant = useSetAtom(assistantAtom);

  const update = (changes: Partial<Assistant>) => {
    setAssistant((current) => ({ ...current, ...changes }));
  };

  const append = (event: AiEvent | AiMessage) => {
    setAssistant((current) =>
      event.type === 'status'
        ? { ...current, activity: event.label }
        : { ...current, entries: merge(current.entries, event) }
    );
  };

  const consume = async (events: AsyncIterable<AiEvent>) => {
    update({ isBusy: true, activity: undefined });

    try {
      for await (const event of events) {
        append(event);

        if (event.type === 'result') {
          $refetch(event.created.map((created) => created.entity));
        }
      }
    } catch (error) {
      append({ type: 'error', message: (error as Error).message });
    }

    const { provider, runs } = await usage();

    update({
      isBusy: false,
      activity: undefined,
      isMock: (runs.at(-1)?.provider ?? provider) === 'mock',
    });
  };

  const run = (events: AsyncIterable<AiEvent>) => {
    queue = queue.then(() => consume(events));

    return queue;
  };

  return { update, append, run };
};

export function useAiHandoff(path?: string) {
  const [handoff, setHandoff] = useAtom(handoffAtom);
  const { run } = useRun();

  const planId = useRef<string>();

  useEffect(() => {
    if (handoff && handoff.path === path) {
      planId.current = handoff.planId;
      setHandoff(undefined);
    }
  }, [handoff]);

  return () => {
    const saving = planId.current;

    return (record: object) => {
      if (!saving) {
        return;
      }

      if (planId.current === saving) {
        planId.current = undefined;
      }

      void run(completePlan(saving, record));
    };
  };
}

export function useAiAssistant() {
  const assistant = useAtomValue(assistantAtom);
  const setHandoff = useSetAtom(handoffAtom);
  const { update, append, run } = useRun();

  const reveal = () => {
    update({
      isOpen: window.matchMedia('(min-width: 1680px)').matches,
      isExpanded: false,
    });
  };

  return {
    ...assistant,
    reveal,
    open: () => {
      update({ isOpen: true });
    },
    close: () => {
      update({ isOpen: false, isExpanded: false });
    },
    setIsExpanded: (isExpanded: boolean) => {
      update({ isExpanded });
    },
    newChat: () => {
      update({ conversationId: v4(), entries: [] });
    },
    send: (text: string, value?: string) => {
      update({ isOpen: true });
      append({ type: 'message', text });

      return run(sendMessage(assistant.conversationId, text, value));
    },
    edit: (plan: AiPlan, field: string, value: string) => {
      return run(updatePlan(plan.planId, field, value));
    },
    confirm: (plan: AiPlan) => {
      return run(confirmPlan(plan.planId, plan.version));
    },
    cancel: (plan: AiPlan) => {
      return run(cancelPlan(plan.planId));
    },
    openInEditor: async (plan: AiPlan, path: string) => {
      const draft = await draftPlan(plan.planId);

      if (draft) {
        reveal();
        setHandoff({ planId: plan.planId, path });
      }

      return draft;
    },
  };
}
