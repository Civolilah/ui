/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import dayjs from 'dayjs';
import customParseFormat from 'dayjs/plugin/customParseFormat';
import { isPlainObject } from 'lodash';
import { AiError } from '$app/common/queries/ai';

dayjs.extend(customParseFormat);

export type AiInput = Record<string, any>;

type Check = (value: any) => boolean;

export type Shape = Record<string, Check>;

export const matches = (pattern: RegExp): Check => {
  return (value) => typeof value === 'string' && pattern.test(value);
};

export const oneOf = (options: readonly unknown[]): Check => {
  return (value) => options.includes(value);
};

export const numberFrom = (minimum: number, maximum = 1e12): Check => {
  return (value) =>
    Number.isFinite(value) && value >= minimum && value <= maximum;
};

export const positive: Check = (value) => {
  return numberFrom(0)(value) && value > 0;
};

export const integerFrom = (minimum: number, maximum = 1e6): Check => {
  return (value) =>
    Number.isInteger(value) && value >= minimum && value <= maximum;
};

export const listOf = (check: Check, maximum: number): Check => {
  return (value) =>
    Array.isArray(value) &&
    value.length > 0 &&
    value.length <= maximum &&
    value.every(check);
};

export const flag = oneOf([true, false]);
export const id = matches(/^(?=.*[A-Z0-9]|.{10})[A-Za-z0-9]{1,32}$/);
export const ids = listOf(id, 25);
export const line = matches(/^(?=.*\S)[^\n\r<>]{1,255}$/);
export const email = matches(/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/);
export const time = matches(/^([01]\d|2[0-3]):[0-5]\d$/);

export const notes: Check = (value) => {
  return typeof value === 'string' && value.length <= 5000;
};

export const text: Check = (value) => {
  return notes(value) && Boolean(value.trim());
};

export const day: Check = (value) => {
  return (
    typeof value === 'string' && dayjs(value, 'YYYY-MM-DD', true).isValid()
  );
};

export const taxes: Shape = {
  tax_name1: line,
  tax_rate1: numberFrom(0, 100),
  tax_name2: line,
  tax_rate2: numberFrom(0, 100),
  tax_name3: line,
  tax_rate3: numberFrom(0, 100),
};

const faultsOf = (input: AiInput, shape: Shape, required: string[]) => {
  const unpaired = [1, 2, 3].filter(
    (index) => `tax_name${index}` in input !== `tax_rate${index}` in input
  );

  return [
    ...required.filter((key) => !(key in input)),
    ...Object.keys(input).filter((key) => !shape[key]?.(input[key])),
    ...unpaired.map((index) => `tax_name${index} with tax_rate${index}`),
  ];
};

export const objectOf = (shape: Shape, required: string[]): Check => {
  return (value) =>
    isPlainObject(value) && !faultsOf(value, shape, required).length;
};

export const validate = (
  input: AiInput,
  shape: Shape,
  required: string[] = []
) => {
  const faults = faultsOf(input, shape, required);

  if (faults.length) {
    throw new AiError('invalid', `Missing or invalid: ${faults.join(', ')}.`);
  }
};
