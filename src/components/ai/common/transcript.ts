/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { findLastIndex, isPlainObject, omit } from 'lodash';
import { AiError } from '$app/common/queries/ai';
import { readTurn } from './turn';

export interface AiToolCall {
  id: string;
  name: string;
  input: Record<string, any>;
}

interface Block {
  type: string;
  json: string;
  call?: AiToolCall;
}

interface Message {
  role: 'user' | 'assistant';
  blocks: Block[];
}

interface Part {
  content: Record<string, any>;
  input: string;
}

const STORED_STOP_REASONS = ['end_turn', 'tool_use', 'stop_sequence'];
const DROPPED_BY_FALLBACK = ['thinking', 'redacted_thinking', 'tool_use'];
const GROWING_FIELDS = ['text', 'thinking', 'signature'];

const textBlock = (text: string): Block => {
  return { type: 'text', json: JSON.stringify({ type: 'text', text }) };
};

const resultBlock = (
  call: AiToolCall,
  content: string,
  isError: boolean
): Block => {
  return {
    type: 'tool_result',
    json: JSON.stringify({
      type: 'tool_result',
      tool_use_id: call.id,
      content,
      is_error: isError,
    }),
    call,
  };
};

const parseInput = (json: string) => {
  const input = JSON.parse(json);

  if (!isPlainObject(input)) {
    throw new AiError('interrupted');
  }

  return input;
};

const replyBlock = ({ content, input }: Part): Block => {
  if (content.type !== 'tool_use') {
    return { type: content.type, json: JSON.stringify(content) };
  }

  const json = input.trim() || '{}';
  const call = JSON.stringify(omit(content, 'input'));

  return {
    type: content.type,
    json: `${call.slice(0, -1)},"input":${json}}`,
    call: { id: content.id, name: content.name, input: parseInput(json) },
  };
};

const replyBlocks = (parts: Part[]) => {
  const fallback = findLastIndex(
    parts,
    ({ content }) => content.type === 'fallback'
  );

  return parts
    .filter(({ content }, index) => {
      return (
        (index > fallback || !DROPPED_BY_FALLBACK.includes(content.type)) &&
        (content.type !== 'text' || content.text.trim())
      );
    })
    .map(replyBlock);
};

export class Transcript {
  private messages: Message[] = [];
  private calls: AiToolCall[] = [];
  private results = new Map<string, Block>();

  constructor(private isChange: (tool: string) => boolean) {}

  get isAnswered() {
    return this.calls.every(({ id }) => this.results.has(id));
  }

  get isNew() {
    return this.messages.length === 1;
  }

  get isReady() {
    return this.messages.at(-1)?.role === 'user';
  }

  answer(id: string, content: string, isError = false) {
    const call = this.calls.find((item) => item.id === id);

    if (call) {
      this.results.set(id, resultBlock(call, content, isError));
    }

    return Boolean(call);
  }

  addUserTurn(texts: string[] = [], unanswered = '') {
    const blocks = [
      ...this.calls.map(
        (call) =>
          this.results.get(call.id) ?? resultBlock(call, unanswered, true)
      ),
      ...texts.map(textBlock),
    ];

    const last = this.messages.at(-1);

    if (last?.role === 'user') {
      last.blocks.push(...blocks);
    } else {
      this.messages.push({ role: 'user', blocks });
    }

    this.calls = [];
    this.results.clear();
  }

  async readReply(
    toolsHash: string,
    signal: AbortSignal,
    onText: (text: string) => void
  ) {
    const parts: Part[] = [];

    let stopReason = '';
    let isComplete = false;

    await readTurn(this.toJson(), toolsHash, signal, (event) => {
      if (event.type === 'content_block_start') {
        parts[event.index] = { content: event.content_block, input: '' };
      }

      if (event.type === 'content_block_delta') {
        const part = parts[event.index];

        GROWING_FIELDS.filter((field) => field in event.delta).forEach(
          (field) => {
            part.content[field] =
              (part.content[field] ?? '') + event.delta[field];
          }
        );

        part.input += event.delta.partial_json ?? '';

        if ('text' in event.delta) {
          onText(
            parts
              .filter(({ content }) => content.type === 'text')
              .map(({ content }) => content.text)
              .join('\n\n')
          );
        }
      }

      if (event.type === 'message_delta') {
        stopReason = event.delta.stop_reason ?? stopReason;
      }

      if (event.type === 'message_stop') {
        isComplete = true;
      }

      if (event.type === 'error') {
        throw new AiError('interrupted');
      }
    });

    if (isComplete && stopReason === 'refusal') {
      this.dropRefusedTurn();

      throw new AiError('refusal');
    }

    const blocks = replyBlocks(parts);

    if (
      !isComplete ||
      !STORED_STOP_REASONS.includes(stopReason) ||
      !blocks.some(({ type }) => type === 'text' || type === 'tool_use')
    ) {
      throw new AiError('interrupted');
    }

    this.messages.push({ role: 'assistant', blocks });
    this.calls = blocks.flatMap(({ call }) => call ?? []);

    return this.calls;
  }

  private dropRefusedTurn() {
    const blocks = this.messages.pop()?.blocks.flatMap((block) => {
      if (!block.call) {
        return [];
      }

      return this.isChange(block.call.name)
        ? block
        : resultBlock(
            block.call,
            'Result withheld: the reply that followed it was refused.',
            true
          );
    });

    if (blocks?.length) {
      this.messages.push({ role: 'user', blocks });
    }
  }

  private toJson() {
    const messages = this.messages.map(({ role, blocks }) => {
      const content = blocks.map(({ json }) => json).join(',');

      return `{"role":"${role}","content":[${content}]}`;
    });

    return `[${messages.join(',')}]`;
  }
}
