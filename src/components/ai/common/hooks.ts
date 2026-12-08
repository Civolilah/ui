/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { atom, useAtom, useAtomValue } from 'jotai';
import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { route } from '$app/common/helpers/route';
import { useCurrentCompany } from '$app/common/hooks/useCurrentCompany';
import { useCurrentCompanyUser } from '$app/common/hooks/useCurrentCompanyUser';
import { useInvoiceEditorPaths } from '$app/common/hooks/useInvoiceEditor';
import { usePreventNavigation } from '$app/common/hooks/usePreventNavigation';
import { AiRecordType } from '$app/common/interfaces/ai';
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
