/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { omitBy } from 'lodash';
import { AiToolResult } from '$app/common/interfaces/ai';
import { AiError } from '$app/common/queries/ai';
import { CHANGES } from './changes';
import { AiPrepared } from './changes/change';
import { AiInput, validate } from './input';
import { LINKS } from './links';
import { AiTool, READS } from './reads';
import { REVIEWS } from './review';
import { getSettings } from './settings';

const TOOLS: Record<string, AiTool> = {
  ...READS,
  ...LINKS,
  ...REVIEWS,
  get_settings: getSettings,
};

const withoutNulls = (input: AiInput): AiInput => {
  return omitBy(input, (value) => value === null);
};

export const isChange = (name: string) => {
  return name in CHANGES;
};

export const prepareChange = async (
  name: string,
  input: AiInput
): Promise<AiPrepared> => {
  const { shape, required, prepare } = CHANGES[name];
  const values = withoutNulls(input);

  validate(values, shape, required);

  return prepare(values);
};

export const runTool = async (
  name: string,
  input: AiInput
): Promise<AiToolResult> => {
  const tool = TOOLS[name];

  if (!tool) {
    throw new AiError(
      'invalid',
      'This version of the app can not do that yet. Tell the user.'
    );
  }

  const values = withoutNulls(input);

  if (tool.shape) {
    validate(values, tool.shape, tool.required);
  }

  return tool.run(values);
};

export const parseField = (name: string, key: string, text: string) => {
  const check = CHANGES[name].shape[key];
  const value = check(text) ? text : Number(text);

  if (!check(value)) {
    throw new AiError('invalid');
  }

  return value;
};
