/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { AxiosError, Method } from 'axios';
import { v4 } from 'uuid';
import { endpoint } from '$app/common/helpers';
import { request } from '$app/common/helpers/request';
import {
  AiAvailability,
  AiCall,
  AiTurn,
  AiTurnPage,
  AiWriteOutcome,
} from '$app/common/interfaces/ai';

const SESSION_KEY = 'AI-SESSION';

interface ErrorDetails {
  status?: number;
  retryAfter?: number;
  toolsHash?: string;
  recordId?: string;
}

export class AiError extends Error {
  constructor(
    public type: string,
    message: string = type,
    public details: ErrorDetails = {}
  ) {
    super(message);
  }
}

const session = () => {
  const id = sessionStorage.getItem(SESSION_KEY) ?? v4();

  sessionStorage.setItem(SESSION_KEY, id);

  return id;
};

const assistant = async <T>(
  method: Method,
  path: string,
  data?: unknown
): Promise<T> => {
  try {
    const response = await request(
      method,
      endpoint(`/api/v1/assistant/${path}`),
      data,
      {
        skipIntercept: true,
        headers: {
          'Content-Type': 'application/json',
          'X-Assistant-Session': session(),
        },
      }
    );

    return response.data;
  } catch (error) {
    const { response } = error as AxiosError<{
      message?: string;
      error_type?: string;
      tools_hash?: string;
    }>;

    throw new AiError(
      response?.data?.error_type ?? (response ? 'unavailable' : 'offline'),
      response?.data?.message,
      {
        status: response?.status,
        retryAfter: Number(response?.headers['retry-after'] ?? 0),
        toolsHash: response?.data?.tools_hash,
      }
    );
  }
};

export const startTurn = (messages: string, toolsHash: string) => {
  return assistant<AiTurn>(
    'POST',
    'messages',
    `{"tools_hash":${JSON.stringify(toolsHash)},"messages":${messages}}`
  );
};

export const fetchTurn = (turnId: string, after: number) => {
  return assistant<AiTurnPage>('GET', `turns/${turnId}?after=${after}`);
};

export const cancelTurn = (turnId: string) => {
  return assistant<void>('DELETE', `turns/${turnId}`);
};

export const giveConsent = (version: number) => {
  return assistant<{ assistant: AiAvailability }>('POST', 'consent', {
    version,
  });
};

export const withdrawConsent = () => {
  return assistant<{ assistant: AiAvailability }>('DELETE', 'consent');
};

export const logWrite = (write: {
  tool: string;
  ids: string[];
  tool_use_id: string;
  args_hash: string;
}) => {
  return assistant<{ write_id: string }>('POST', 'writes', write);
};

export const settleWrite = (
  writeId: string,
  result: {
    outcome: AiWriteOutcome;
    executed_ids: string[];
    skipped_ids: string[];
  }
) => {
  return assistant<unknown>('PUT', `writes/${writeId}`, result);
};

const parse = (text: string) => {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
};

const explain = (status?: number, message = '') => {
  if (status === 401 || status === 403) {
    return 'This user is not allowed to do this.';
  }

  if (message.toLowerCase().includes('no query results')) {
    return 'No such record.';
  }

  return message.slice(0, 300) || 'The server refused it.';
};

const failure = (error: AxiosError) => {
  const status = error.response?.status;

  if (!status || status >= 500) {
    return new AiError('unknown', 'The server could not be reached.');
  }

  return new AiError('refused', explain(status), { status });
};

export const callTool = async <T>({ tool, ...args }: AiCall): Promise<T> => {
  const response = await request(
    'POST',
    endpoint('/api/v1/mcp'),
    {
      jsonrpc: '2.0',
      id: v4(),
      method: 'tools/call',
      params: { name: tool, arguments: args },
    },
    {
      skipIntercept: true,
      headers: { Accept: 'application/json, text/event-stream' },
    }
  ).catch((error) => {
    throw failure(error);
  });

  const { result, error } = response.data;

  if (!result) {
    throw new AiError(
      error?.code === -32603 ? 'unknown' : 'refused',
      explain(undefined, error?.message)
    );
  }

  if (!result.isError) {
    return result.structuredContent.body;
  }

  const text = result.content?.[0]?.text ?? '';
  const answer = result.structuredContent ?? parse(text) ?? { message: text };
  const status = answer.status;
  const errors: string[][] = Object.values(answer.body?.errors ?? {});
  const message = errors.flat()[0] ?? answer.body?.message ?? answer.message;

  const isUnknown =
    status >= 500 ||
    answer.operation_may_have_completed ||
    (status === 429 && message?.toLowerCase().includes('duplicate request'));

  throw new AiError(
    isUnknown ? 'unknown' : 'refused',
    explain(status, message),
    { status, recordId: answer.entity_id ?? undefined }
  );
};
