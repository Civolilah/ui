/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { groupBy, mapValues, round, sumBy } from 'lodash';
import {
  AiAnswer,
  AiList,
  AiRecordType,
  AiToolResult,
} from '$app/common/interfaces/ai';
import { money } from './context';
import {
  AiRecord,
  currencyIdOf,
  modelFacts,
  RECORDS,
  remember,
  rowOf,
} from './records';

export interface AiPage {
  data: AiRecord[];
  meta: { pagination: { total: number; current_page: number } };
}

interface Meta {
  total?: number;
  complete?: boolean;
  note?: string;
  [key: string]: unknown;
}

const MAXIMUM_LENGTH = 8000;

export const lists = new Map<string, AiList>();

const encode = (
  ref: string,
  entity: string,
  rows: object[],
  kept: number,
  { total = rows.length, complete = true, note = '', ...meta }: Meta
): string => {
  const isCut = kept < rows.length;

  const notes = [
    !complete && `Partial: ${kept} of ${total} shown. Do not total.`,
    isCut && `Only the first ${kept} rows fit here.`,
    note,
  ].filter(Boolean);

  const content = JSON.stringify({
    ref,
    entity,
    meta: {
      total,
      returned: kept,
      complete: complete && !isCut,
      ...meta,
      ...(notes.length && { note: notes.join(' ') }),
    },
    rows: rows.slice(0, kept),
  });

  return content.length > MAXIMUM_LENGTH && kept
    ? encode(ref, entity, rows, kept - 1, { total, complete, note, ...meta })
    : content;
};

export const toResult = (
  entity: string,
  rows: object[],
  meta: Meta = {},
  list?: AiList
): AiToolResult => {
  const ref = `r${lists.size + 1}`;

  lists.set(ref, list ?? { rows: [], total: 0, totals: [] });

  return { content: encode(ref, entity, rows, rows.length, meta) };
};

export const toAnswer = (
  entity: string,
  answer: AiAnswer,
  rows: object[],
  meta: Meta = {}
): AiToolResult => {
  const note = `The app shows this under your reply. Say only what stands out, in a sentence or two, and never repeat the rows. ${meta.note ?? ''}`;

  return { ...toResult(entity, rows, { ...meta, note }), answer };
};

const totalsOf = (type: AiRecordType, records: AiRecord[]) => {
  const { sums, counts, amount } = RECORDS[type];

  if (!sums || !amount) {
    return {
      totals: [],
      meta:
        type === 'recurring_invoice'
          ? {
              note: 'No totals: each repeats at its own frequency. Do not total.',
            }
          : {},
    };
  }

  const counted = records.filter((record) => {
    return counts?.(record, records) ?? true;
  });

  const groups = groupBy(counted, (record) => currencyIdOf(type, record));
  const leftOut = records.length - counted.length;

  return {
    totals: leftOut
      ? []
      : Object.entries(groups).map(([currencyId, group]) => {
          return money(sumBy(group, amount), currencyId);
        }),
    meta: {
      totals_by_currency: mapValues(groups, (group) => {
        const figures = group.map(sums);

        return mapValues(figures[0], (_, key) => {
          return round(sumBy(figures, key), 6);
        });
      }),
      ...(leftOut && {
        note: `The totals leave out ${leftOut} rows that do not count: drafts, cancelled or failed ones.`,
      }),
    },
  };
};

export const toList = (
  type: AiRecordType,
  { data, meta: { pagination } }: AiPage
) => {
  const { total, current_page } = pagination;
  const isComplete = current_page === 1 && total <= data.length;
  const { totals, meta } = totalsOf(type, data);

  data.forEach((record) => {
    remember(type, record);
    remember('client', record.client);
  });

  return toResult(
    RECORDS[type].tool,
    data.map((record) => modelFacts(type, record)),
    { ...(isComplete && meta), total, complete: isComplete },
    {
      rows: data.map((record) => rowOf(type, record)),
      total,
      totals: isComplete && data.length > 1 ? totals : [],
    }
  );
};
