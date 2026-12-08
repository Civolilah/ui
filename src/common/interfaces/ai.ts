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

export interface AiTurn {
  turn_id: string;
  channel: string;
}

export interface AiTurnMessage {
  turn_id: string;
  seq: number;
  events: { event: string | null; data: string }[];
  done: boolean;
  status?: string;
  error_type?: string;
  retry_after?: number;
  overflow?: boolean;
}

export interface AiTurnPage {
  turn_id: string;
  messages: AiTurnMessage[];
  done: boolean;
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
  action?: 'retry' | 'continue' | 'new_chat' | 'reload';
}

export type AiEntry = { id: string } & (
  | { type: 'message'; text: string }
  | { type: 'reply'; text: string }
  | ({ type: 'answer' } & AiAnswer)
  | ({ type: 'receipt' } & AiReceipt)
  | AiChange
);
