/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { getDefaultStore } from 'jotai';
import { pusherAtom } from '$app/common/hooks/useSockets';
import { AiTurnMessage } from '$app/common/interfaces/ai';
import {
  AiError,
  cancelTurn,
  fetchTurn,
  startTurn,
} from '$app/common/queries/ai';

const SOCKET_EVENT = 'pusher::assistant.turn';
const FIRST_MESSAGE_WAIT = 4000;
const SILENCE_WAIT = 10000;
const POLL_WAIT = 1000;
const TURN_LIMIT = 200000;

const close = ({ status, error_type, retry_after }: AiTurnMessage) => {
  if (status === 'refused') {
    throw new AiError(error_type ?? 'upstream_unavailable', undefined, {
      retryAfter: retry_after,
    });
  }

  if (status === 'failed' || status === 'replaced') {
    throw new AiError('interrupted');
  }
};

const fetchPage = async (turnId: string, after: number) => {
  try {
    return await fetchTurn(turnId, after);
  } catch (error) {
    const { status } = (error as AiError).details;

    if (!status || status === 429 || status >= 500) {
      return { messages: [], done: false };
    }

    throw new AiError('interrupted');
  }
};

export const readTurn = async (
  messages: string,
  toolsHash: string,
  signal: AbortSignal,
  onEvent: (event: Record<string, any>) => void
) => {
  const received = new Map<string, AiTurnMessage>();

  let turnId: string | undefined;
  let delay = POLL_WAIT;
  let wake = () => {};

  const keep = (message: AiTurnMessage) => {
    received.set(`${message.turn_id}:${message.seq}`, message);
  };

  const receive = (event: Event) => {
    const message: AiTurnMessage = (event as CustomEvent).detail.data;

    if (turnId && message.turn_id !== turnId) {
      return;
    }

    if (!message.overflow) {
      keep(message);
    }

    delay = SILENCE_WAIT;
    wake();
  };

  const stop = () => {
    wake();
  };

  const wait = () => {
    return new Promise<void>((resolve) => {
      const timeout = setTimeout(resolve, delay);

      wake = () => {
        clearTimeout(timeout);
        resolve();
      };
    });
  };

  window.addEventListener(SOCKET_EVENT, receive);
  signal.addEventListener('abort', stop);

  try {
    const turn = await startTurn(messages, toolsHash);
    const giveUpAt = Date.now() + TURN_LIMIT;
    const pusher = getDefaultStore().get(pusherAtom);

    turnId = turn.turn_id;

    if (pusher?.channel(turn.channel)?.subscribed) {
      delay = Math.max(delay, FIRST_MESSAGE_WAIT);
    }

    let next = 1;

    const take = () => {
      const message = received.get(`${turnId}:${next}`);

      if (message) {
        received.delete(`${turnId}:${next}`);
        next += 1;
      }

      return message;
    };

    while (!signal.aborted && Date.now() < giveUpAt) {
      const message = take();

      if (message) {
        message.events.forEach(({ data }) => onEvent(JSON.parse(data)));

        if (message.done) {
          return close(message);
        }

        continue;
      }

      await wait();

      if (signal.aborted || received.has(`${turnId}:${next}`)) {
        continue;
      }

      const page = await fetchPage(turnId, next - 1);

      page.messages.forEach(keep);
      delay = POLL_WAIT;

      if (page.done && !page.messages.some(({ done }) => done)) {
        throw new AiError('interrupted');
      }
    }

    cancelTurn(turnId).catch(() => {});

    throw new AiError(signal.aborted ? 'stopped' : 'interrupted');
  } finally {
    window.removeEventListener(SOCKET_EVENT, receive);
    signal.removeEventListener('abort', stop);
  }
};
