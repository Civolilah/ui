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
import { AiReply, AiReplyPart, AiTicket } from '$app/common/interfaces/ai';
import { AiError, fetchMessage, stopMessage } from '$app/common/queries/ai';

const SOCKET_EVENT = 'pusher::assistant.turn';
const FIRST_PART_WAIT = 4000;
const SILENCE_WAIT = 10000;
const POLL_WAIT = 1000;
const QUIET_POLL_WAIT = 5000;
const REPLY_LIMIT = 240000;
const FAILURES_BORNE = 3;
const ENDED = ['done', 'stopped', 'failed', 'refused'];

const isSubscribed = (channel: string) => {
  const pusher = getDefaultStore().get(pusherAtom);

  return Boolean(pusher?.channel(channel)?.subscribed);
};

const isWorthAnotherTry = ({ details }: AiError) => {
  return !details.status || details.status === 429 || details.status >= 500;
};

export const readTurn = async (
  post: () => Promise<AiTicket>,
  signal: AbortSignal,
  onText: (text: string) => void
): Promise<AiReply> => {
  const parts: AiReplyPart[] = [];

  let characters: string[] = [];
  let wake = () => {};

  const receive = (event: Event) => {
    parts.push((event as CustomEvent).detail.data);
    wake();
  };

  const interrupt = () => {
    wake();
  };

  const wait = (delay: number) => {
    return new Promise<void>((resolve) => {
      const timeout = setTimeout(resolve, delay);

      wake = () => {
        clearTimeout(timeout);
        resolve();
      };
    });
  };

  const show = (text: string, offset: number) => {
    const added = Array.from(text).slice(characters.length - offset);

    if (added.length) {
      characters = [...characters, ...added];
      onText(characters.join(''));
    }
  };

  window.addEventListener(SOCKET_EVENT, receive);
  signal.addEventListener('abort', interrupt);

  try {
    const ticket = await post();
    const isLive = isSubscribed(ticket.channel);
    const giveUpAt = Date.now() + REPLY_LIMIT;

    let delay = isLive ? FIRST_PART_WAIT : 0;
    let failures = 0;

    while (!signal.aborted) {
      const part = parts.shift();

      if (part) {
        const isOurs =
          part.message_id === ticket.message_id &&
          part.attempt === ticket.attempt;

        const isNext = !part.done && part.offset <= characters.length;

        if (!isOurs) {
          continue;
        }

        if (isNext) {
          show(part.text, part.offset);
          delay = SILENCE_WAIT;

          continue;
        }
      } else {
        await wait(delay);

        if (signal.aborted || parts.length) {
          continue;
        }
      }

      try {
        const reply = await fetchMessage(ticket.message_id);

        failures = 0;
        show(reply.text, 0);

        if (ENDED.includes(reply.status)) {
          return reply;
        }
      } catch (error) {
        const failure = error as AiError;

        if (failure.type === 'conversation_not_found') {
          throw failure;
        }

        if (!isWorthAnotherTry(failure)) {
          throw new AiError('interrupted');
        }

        failures += 1;
      }

      const isLate = Date.now() >= giveUpAt;

      if (isLate && (!failures || failures > FAILURES_BORNE)) {
        throw new AiError('interrupted');
      }

      delay = isLive ? QUIET_POLL_WAIT : POLL_WAIT;
    }

    stopMessage(ticket.message_id).catch(() => undefined);

    throw new AiError('stopped');
  } finally {
    window.removeEventListener(SOCKET_EVENT, receive);
    signal.removeEventListener('abort', interrupt);
  }
};
