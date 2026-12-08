/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { t } from 'i18next';
import { round } from 'lodash';
import { ModuleBitmask } from '$app/common/enums/module-bitmask';
import { trans } from '$app/common/helpers';
import { Permissions } from '$app/common/hooks/permissions/useHasPermission';
import {
  AiCall,
  AiCard,
  AiField,
  AiReceipt,
  AiRecordType,
  AiWriteOutcome,
} from '$app/common/interfaces/ai';
import { Invoice } from '$app/common/interfaces/invoice';
import { AiError } from '$app/common/queries/ai';
import { can, currencyOf, isEnabled, money } from '../context';
import { AiInput, Shape } from '../input';
import {
  AiRecord,
  currencyIdOf,
  readRecord,
  remember,
  rowOf,
} from '../records';

export interface AiCallResult {
  body?: AiRecord;
  error?: AiError;
}

export interface AiSettled {
  outcome: AiWriteOutcome;
  content: string;
  executedIds: string[];
  skippedIds: string[];
  receipt: AiReceipt;
}

export interface AiPrepared {
  card: AiCard;
  call: AiCall;
  logIds: string[];
  draft?: () => Promise<Invoice>;
  settle: (result: AiCallResult) => Promise<AiSettled>;
}

export interface AiChangeTool {
  shape: Shape;
  required: string[];
  prepare: (input: AiInput) => Promise<AiPrepared>;
}

interface Creation {
  type: AiRecordType;
  title: string;
  name: string;
  total?: number;
  relations?: object;
  note?: string;
  hint?: string;
}

const MODULES: Partial<Record<AiRecordType, ModuleBitmask>> = {
  invoice: ModuleBitmask.Invoices,
  quote: ModuleBitmask.Quotes,
  recurring_invoice: ModuleBitmask.RecurringInvoices,
  vendor: ModuleBitmask.Vendors,
  expense: ModuleBitmask.Expenses,
  project: ModuleBitmask.Projects,
  task: ModuleBitmask.Tasks,
};

const TOTAL_DIFFERS: Partial<Record<AiRecordType, string>> = {
  invoice: 'assistant_total_differs',
  quote: 'assistant_total_differs_quote',
  recurring_invoice: 'assistant_total_differs_recurring',
  payment: 'assistant_total_differs_payment',
};

export const invalid = (message: string) => {
  return new AiError('invalid', message);
};

export const isModuleOn = (type: AiRecordType) => {
  const module = MODULES[type];

  return !module || isEnabled(module);
};

export const assertEnabled = (type: AiRecordType) => {
  if (!isModuleOn(type)) {
    throw invalid('This is turned off in Enabled Modules for this company.');
  }
};

export const assertCanCreate = (type: AiRecordType) => {
  assertEnabled(type);

  if (!can(`create_${type}` as Permissions)) {
    throw invalid(`The user is not allowed to add: ${type.replace('_', ' ')}.`);
  }
};

export const assertPrecision = (amount: number, currencyId: string) => {
  const precision = currencyOf(currencyId)?.precision ?? 2;

  if (round(amount, precision) !== amount) {
    throw invalid(
      'The amount has more decimals than its currency: ask for the exact amount.'
    );
  }
};

export const undoNote = (key: string) => {
  return trans('assistant_undo_how', { undo: t(key) });
};

export const field = (
  key: string,
  label: string,
  text: string,
  editing: Partial<AiField> = {}
): AiField => {
  return { key, label, text, ...editing };
};

export const notDone = (reason: string, explanation = reason): AiSettled => {
  return {
    outcome: 'failed',
    content: `Not done: ${explanation}`,
    executedIds: [],
    skippedIds: [],
    receipt: {
      status: 'failed',
      title: trans('assistant_not_done', { reason }),
      records: [],
      skipped: [],
    },
  };
};

const unconfirmed = (): AiSettled => {
  return {
    outcome: 'unknown',
    content:
      'Whether this change was made could not be confirmed. Do not retry; ask the user to check.',
    executedIds: [],
    skippedIds: [],
    receipt: {
      status: 'unknown',
      title: t('assistant_unknown_any'),
      records: [],
      skipped: [],
    },
  };
};

const findCreated = async (
  type: AiRecordType,
  { body, error }: AiCallResult
): Promise<AiRecord | undefined> => {
  const id = error?.details.recordId;

  return id ? readRecord(type, id).catch(() => undefined) : body?.data;
};

export const settleCreation = ({
  type,
  title,
  name,
  total,
  relations,
  note,
  hint,
}: Creation) => {
  return async (result: AiCallResult): Promise<AiSettled> => {
    if (result.error?.type === 'refused') {
      return notDone(result.error.message);
    }

    const created = await findCreated(type, result);

    if (!created?.id) {
      return unconfirmed();
    }

    const record: AiRecord = { ...relations, ...created };
    const currencyId = currencyIdOf(type, record);

    const isDifferent =
      total !== undefined && round(record.amount - total, 6) !== 0;

    const facts = [
      record.number && `number ${record.number}`,
      total !== undefined && `total ${record.amount}`,
      isDifferent && `the card showed ${total}`,
    ].filter(Boolean);

    remember(type, record);

    return {
      outcome: 'done',
      content: [
        `Saved ${name} ${record.id}${facts.length ? ` (${facts.join(', ')})` : ''}.`,
        hint,
      ]
        .filter(Boolean)
        .join(' '),
      executedIds: [record.id],
      skippedIds: [],
      receipt: {
        status: 'done',
        title: t(title),
        records: [rowOf(type, record)],
        skipped: [],
        note: isDifferent
          ? trans(TOTAL_DIFFERS[type] as string, {
              amount: money(total, currencyId),
            })
          : note,
      },
    };
  };
};
