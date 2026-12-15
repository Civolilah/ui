/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { v4 } from 'uuid';
import {
  AiReply,
  AiRequest,
  AiResult,
  AiTicket,
  AiToolCall,
} from '$app/common/interfaces/ai';
import {
  AiError,
  retryMessage,
  sendMessage,
  stopMessage,
} from '$app/common/queries/ai';
import { readTurn } from './turn';

interface Words {
  text?: string;
  context?: string;
}

const started = new Set<string>();

export const stopReply = async (messageId: string) => {
  await stopMessage(messageId).catch((error: AiError) => {
    if (error.type !== 'conversation_not_found') {
      throw error;
    }
  });
};

const join = (earlier = '', later = '') => {
  return [earlier, later].filter(Boolean).join('\n\n');
};

const requestOf = (
  text = '',
  context = '',
  results: AiResult[] = []
): AiRequest => {
  const request: AiRequest = { idempotency_key: v4() };

  if (text) {
    request.text = text;
  }

  if (context) {
    request.context = context;
  }

  if (results.length) {
    request.results = results;
  }

  return request;
};

const merge = (earlier: AiRequest, later: AiRequest) => {
  return requestOf(
    join(earlier.text, later.text),
    later.context || earlier.context,
    [...(earlier.results ?? []), ...(later.results ?? [])]
  );
};

const isRefusal = (error: unknown) => {
  return (
    error instanceof AiError && !['offline', 'unavailable'].includes(error.type)
  );
};

const failureOf = ({
  status,
  error_type,
  stop_reason,
  retry_after,
}: AiReply) => {
  const isCutShort =
    status === 'stopped' ||
    (error_type === 'upstream_unavailable' && retry_after === null);

  if (status === 'refused') {
    return new AiError('refusal');
  }

  if (isCutShort) {
    return new AiError('interrupted');
  }

  if (!error_type) {
    return new AiError(stop_reason === 'max_tokens' ? 'too_long' : 'empty');
  }

  return new AiError(error_type, undefined, {
    retryAfter: retry_after ?? undefined,
  });
};

export class Transcript {
  conversationId?: string;

  private messageId?: string;
  private calls: AiToolCall[] = [];
  private results = new Map<string, AiResult>();
  private pending?: AiRequest;
  private next?: AiRequest;
  private mayHaveLanded = false;

  get isAnswered() {
    return this.calls.every(({ id }) => this.results.has(id));
  }

  get isNew() {
    return !this.conversationId;
  }

  answer(id: string, content: string, isError = false) {
    const isOpen = this.calls.some((call) => call.id === id);

    if (isOpen) {
      this.results.set(id, { tool_use_id: id, content, is_error: isError });
    }

    return isOpen;
  }

  queue({ text, context }: Words = {}, unanswered = '') {
    const results = this.calls.map((call) => {
      return (
        this.results.get(call.id) ?? {
          tool_use_id: call.id,
          content: unanswered,
          is_error: true,
        }
      );
    });

    const request = requestOf(text, context, results);

    this.next = this.next ? merge(this.next, request) : request;
    this.calls = [];
    this.results.clear();
  }

  async readReply(
    toolsHash: string,
    signal: AbortSignal,
    onText: (text: string) => void
  ) {
    const reply = await readTurn(() => this.post(toolsHash), signal, onText);

    if (reply.status !== 'done') {
      throw failureOf(reply);
    }

    this.calls = reply.tool_calls;

    return this.calls;
  }

  private async post(toolsHash: string) {
    await this.settle(toolsHash);

    if (!this.pending) {
      return this.again();
    }

    try {
      const ticket = await this.send(this.pending, toolsHash);

      this.pending = undefined;
      this.mayHaveLanded = false;

      return ticket;
    } catch (error) {
      this.mayHaveLanded = !isRefusal(error);

      throw error;
    }
  }

  private async again() {
    if (!this.messageId) {
      throw new AiError('interrupted');
    }

    return this.take(await retryMessage(this.messageId));
  }

  private async settle(toolsHash: string) {
    if (!this.next) {
      return;
    }

    if (this.pending && this.mayHaveLanded) {
      try {
        const ticket = await this.send(this.pending, toolsHash);

        this.pending = undefined;

        await stopMessage(ticket.message_id).catch(() => undefined);
      } catch (error) {
        if (!isRefusal(error)) {
          throw error;
        }
      }

      this.mayHaveLanded = false;
    }

    this.pending = this.pending ? merge(this.pending, this.next) : this.next;
    this.next = undefined;
  }

  private async send(request: AiRequest, toolsHash: string) {
    try {
      return this.take(
        await sendMessage(request, toolsHash, this.conversationId)
      );
    } catch (error) {
      const blocking =
        error instanceof AiError ? error.details.messageId : undefined;

      if (!blocking || !started.has(blocking)) {
        throw error;
      }

      await stopReply(blocking);

      return this.take(
        await sendMessage(request, toolsHash, this.conversationId)
      );
    }
  }

  private take(ticket: AiTicket) {
    this.conversationId = ticket.conversation_id;
    this.messageId = ticket.message_id;

    started.add(ticket.message_id);

    return ticket;
  }
}
