/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import dayjs from 'dayjs';
import { atom, useAtom, useAtomValue } from 'jotai';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';
import { trans } from '$app/common/helpers';
import { route } from '$app/common/helpers/route';
import { useCompanyTimeFormat } from '$app/common/hooks/useCompanyTimeFormat';
import { useCurrentCompany } from '$app/common/hooks/useCurrentCompany';
import { useCurrentCompanyDateFormats } from '$app/common/hooks/useCurrentCompanyDateFormats';
import { useCurrentCompanyUser } from '$app/common/hooks/useCurrentCompanyUser';
import { useInvoiceEditorPaths } from '$app/common/hooks/useInvoiceEditor';
import { usePreventNavigation } from '$app/common/hooks/usePreventNavigation';
import { AiNotice, AiRecordType } from '$app/common/interfaces/ai';
import { Invoice } from '$app/common/interfaces/invoice';
import { assistantAtom, completeDraft, send, update } from './assistant';
import { pathOf } from './records';

interface Handoff {
  changeId: string;
  path: string;
}

export const handoffAtom = atom<Handoff | undefined>(undefined);

export function useIsAiOffered() {
  const assistant = useCurrentCompanyUser()?.assistant;

  return Boolean(assistant?.available || assistant?.reason === 'company_off');
}

export function useIsAiAvailable() {
  const company = useCurrentCompany();
  const isOffered = useIsAiOffered();

  return isOffered && Boolean(company?.settings.enable_ai_assistant);
}

export function useHasAiConsent() {
  const assistant = useCurrentCompanyUser()?.assistant;

  return Boolean(
    assistant && (assistant.consented_version ?? 0) >= assistant.consent_version
  );
}

export function useAiHandoff(path?: string) {
  const [handoff, setHandoff] = useAtom(handoffAtom);

  const changeId = useRef<string>();

  useEffect(() => {
    if (handoff && handoff.path === path) {
      changeId.current = handoff.changeId;
      setHandoff(undefined);
    }
  }, [handoff]);

  return () => {
    const saving = changeId.current;

    return (invoice: Invoice) => {
      if (!saving) {
        return;
      }

      if (changeId.current === saving) {
        changeId.current = undefined;
      }

      void completeDraft(saving, invoice);
    };
  };
}

export function useAiAssistant() {
  const assistant = useAtomValue(assistantAtom);
  const hasConsent = useHasAiConsent();
  const { pathname } = useLocation();

  return {
    ...assistant,
    open: () => {
      update({ isOpen: true });
    },
    close: () => {
      update({ isOpen: false, isExpanded: false });
    },
    reveal: () => {
      update({
        isOpen: window.matchMedia('(min-width: 1680px)').matches,
        isExpanded: false,
      });
    },
    setIsExpanded: (isExpanded: boolean) => {
      update({ isExpanded });
    },
    ask: (text: string) => {
      update({ isOpen: true });

      if (hasConsent) {
        void send(text, pathname);
      }

      return hasConsent;
    },
  };
}

export function useNoticeText({ text, until }: AiNotice) {
  const [t] = useTranslation();
  const { timeFormat } = useCompanyTimeFormat();
  const { dateFormat } = useCurrentCompanyDateFormats();

  if (!until) {
    return t(text);
  }

  const resetsAt = dayjs(until);
  const time = resetsAt.format(timeFormat.replace(':ss', ''));
  const isToday = resetsAt.isSame(dayjs(), 'day');
  const isPause = text === 'assistant_paused';

  const isAfterTomorrow = !resetsAt.isBefore(
    dayjs().add(2, 'day').startOf('day')
  );

  if (isPause) {
    return trans(
      isToday ? 'assistant_paused_at' : 'assistant_paused_tomorrow',
      { time }
    );
  }

  if (isAfterTomorrow) {
    return trans('assistant_limit_on', { date: resetsAt.format(dateFormat) });
  }

  return trans(isToday ? 'assistant_limit_at' : 'assistant_limit_tomorrow', {
    time,
  });
}

export function useAiNavigation() {
  const invoicePaths = useInvoiceEditorPaths();
  const preventNavigation = usePreventNavigation();
  const { reveal } = useAiAssistant();

  const visit = (url: string) => {
    preventNavigation({ url, fn: reveal });
  };

  const urlOf = (type: AiRecordType, id: string) => {
    return type === 'invoice'
      ? route(invoicePaths.edit, { id })
      : pathOf(type, id);
  };

  return { visit, urlOf };
}
