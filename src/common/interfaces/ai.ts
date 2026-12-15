/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

export interface AiAvailability {
  available: boolean;
  reason: string | null;
  consent_version: number;
  consented_version: number | null;
  tools_hash: string;
  tools_hash_read: string;
  tools: string[];
}

export interface AiToolCall {
  id: string;
  name: string;
  input: Record<string, any>;
}

export interface AiResult {
  tool_use_id: string;
  content: string;
  is_error?: boolean;
}

export interface AiRequest {
  idempotency_key: string;
  text?: string;
  context?: string;
  results?: AiResult[];
}

export interface AiTicket {
  conversation_id: string;
  message_id: string;
  attempt: number;
  channel: string;
  event: string;
}

export interface AiReplyPart {
  message_id: string;
  attempt: number;
  offset: number;
  text: string;
  done: boolean;
  status?: string;
}

export type AiReplyStatus =
  | 'queued'
  | 'running'
  | 'done'
  | 'stopped'
  | 'failed'
  | 'refused';

export interface AiReply {
  conversation_id: string;
  message_id: string;
  status: AiReplyStatus;
  stop_reason: string | null;
  error_type: string | null;
  retry_after: number | null;
  text: string;
  tool_calls: AiToolCall[];
}

export interface AiCall {
  tool: string;
  operation: string;
  parameters?: Record<string, string>;
  query?: Record<string, string>;
  data?: object;
}

export type AiWriteOutcome = 'done' | 'partial' | 'failed' | 'unknown';

export type AiRecordType =
  | 'invoice'
  | 'quote'
  | 'recurring_invoice'
  | 'client'
  | 'payment'
  | 'product'
  | 'vendor'
  | 'expense'
  | 'project'
  | 'task';

export interface AiRow {
  id: string;
  type?: AiRecordType;
  label: string;
  title?: string;
  detail?: string;
  amount?: string;
  isLate?: boolean;
}

export interface AiList {
  rows: AiRow[];
  total: number;
  totals: string[];
}

export interface AiAnswerRow {
  label: string;
  group?: string;
  detail?: string;
  value?: string;
  path?: string;
  action?: { label: string; prompt?: string };
  isTotal?: boolean;
}

export interface AiAnswer {
  title?: string;
  rows: AiAnswerRow[];
  note?: string;
}

export interface AiToolResult {
  content: string;
  answer?: AiAnswer;
}

export interface AiOption {
  value: string;
  label: string;
}

export interface AiField {
  key: string;
  label: string;
  text: string;
  value?: string;
  input?: 'text' | 'date' | 'select' | 'client';
  options?: AiOption[];
}

export interface AiItem {
  label: string;
  detail?: string;
  value?: string;
  skipped?: string;
  warning?: string;
}

export interface AiCard {
  type: AiRecordType;
  title: string;
  effect: string;
  risk: string;
  fields: AiField[];
  items?: AiItem[];
  totals?: AiField[];
  warnings: string[];
  hasDraft?: boolean;
}

export type AiChangeStatus =
  | 'ready'
  | 'executing'
  | 'done'
  | 'failed'
  | 'unknown'
  | 'cancelled';

export interface AiChange {
  type: 'change';
  id: string;
  tool: string;
  status: AiChangeStatus;
  input: Record<string, any>;
  card: AiCard;
  isEdited?: boolean;
}

export interface AiReceipt {
  title: string;
  status: AiWriteOutcome;
  records: AiRow[];
  skipped: AiItem[];
  note?: string;
}

export interface AiNotice {
  text: string;
  action?: 'retry' | 'continue' | 'new_chat' | 'reload' | 'stop_and_send';
  until?: number;
}

export type AiEntry = { id: string } & (
  | { type: 'message'; text: string }
  | { type: 'reply'; text: string }
  | ({ type: 'answer' } & AiAnswer)
  | ({ type: 'receipt' } & AiReceipt)
  | AiChange
);
