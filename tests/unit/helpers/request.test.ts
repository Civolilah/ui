/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2026. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import type { AxiosError } from 'axios';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import type { ValidationBag } from '$app/common/interfaces/validation-bag';

const toastError = vi.fn();

vi.mock('$app/common/helpers/toast/toast', () => ({
  toast: {
    error: (...args: unknown[]) => toastError(...args),
    processing: vi.fn(),
  },
}));

vi.mock('$app/common/queries/common/headers', () => ({
  defaultHeaders: () => ({}),
}));

vi.mock('$app/common/helpers', () => ({
  checkJsonObject: () => null,
}));

vi.mock('$app/common/hooks/useRefetch', () => ({
  $refetch: vi.fn(),
}));

import { handleResponseError } from '$app/common/helpers/request';

class MemoryStorage {
  private items = new Map<string, string>();

  getItem(key: string) {
    return this.items.has(key) ? (this.items.get(key) as string) : null;
  }

  setItem(key: string, value: string) {
    this.items.set(key, String(value));
  }

  removeItem(key: string) {
    this.items.delete(key);
  }

  clear() {
    this.items.clear();
  }
}

function makeError(
  status: number,
  data?: unknown,
  token?: string,
  url = '/api/v1/clients'
): AxiosError<ValidationBag> {
  const headers = token ? { 'X-Api-Token': token } : {};

  return {
    name: 'AxiosError',
    message: `Request failed with status code ${status}`,
    config: { url, headers },
    response: {
      status,
      statusText: '',
      headers: {},
      config: { url, headers },
      data,
    },
  } as AxiosError<ValidationBag>;
}

let shared: MemoryStorage;
let tab: MemoryStorage;
let reload: ReturnType<typeof vi.fn>;
let sent: string[];
let fakeWindow: {
  location: { reload: ReturnType<typeof vi.fn> };
  InvoiceNinjaApp?: { postMessage: (message: string) => void };
};

beforeEach(() => {
  shared = new MemoryStorage();
  tab = new MemoryStorage();
  reload = vi.fn();
  sent = [];
  toastError.mockClear();

  fakeWindow = {
    location: { reload },
  };

  vi.stubGlobal('localStorage', shared);
  vi.stubGlobal('sessionStorage', tab);
  vi.stubGlobal('window', fakeWindow);
});

describe('handleResponseError (403 handling)', () => {
  test.each([
    'Invalid token',
    'Invalid Token',
    'User inactive',
    '  Invalid token  ',
  ])('clears storage before reloading and skips toast for signed-in 403 "%s"', async (message) => {
    shared.setItem('X-NINJA-TOKEN', 'expired-token');
    shared.setItem('displayChromeExtensionBanner', 'false');

    let tokenDuringReload: string | null = 'not-checked';
    reload.mockImplementation(() => {
      tokenDuringReload = shared.getItem('X-NINJA-TOKEN');
    });

    const error = makeError(403, { message }, 'expired-token');

    await expect(handleResponseError(error)).rejects.toBe(error);

    expect(reload).toHaveBeenCalledTimes(1);
    expect(tokenDuringReload).toBeNull();
    expect(shared.getItem('X-NINJA-TOKEN')).toBeNull();
    expect(shared.getItem('displayChromeExtensionBanner')).toBe('false');
    expect(toastError).not.toHaveBeenCalled();
  });

  test('clears only tab-pinned session token and preserves shared company on 403 "Invalid token"', async () => {
    tab.setItem('X-NINJA-TOKEN', 'tab-token');
    tab.setItem('X-CURRENT-INDEX', '1');
    shared.setItem('X-NINJA-TOKEN', 'shared-token');

    const error = makeError(403, { message: 'Invalid token' }, 'tab-token');

    await expect(handleResponseError(error)).rejects.toBe(error);

    expect(tab.getItem('X-NINJA-TOKEN')).toBeNull();
    expect(tab.getItem('X-CURRENT-INDEX')).toBeNull();
    expect(shared.getItem('X-NINJA-TOKEN')).toBe('shared-token');
    expect(reload).toHaveBeenCalledTimes(1);
    expect(toastError).not.toHaveBeenCalled();
  });

  test('ignores a second in-flight 403 from the cleared tab token without touching shared storage', async () => {
    tab.setItem('X-NINJA-TOKEN', 'tab-token');
    tab.setItem('X-CURRENT-INDEX', '1');
    shared.setItem('X-NINJA-TOKEN', 'shared-token');

    const first = makeError(403, { message: 'Invalid token' }, 'tab-token');
    const second = makeError(403, { message: 'Invalid token' }, 'tab-token');

    await expect(handleResponseError(first)).rejects.toBe(first);
    await expect(handleResponseError(second)).rejects.toBe(second);

    expect(tab.getItem('X-NINJA-TOKEN')).toBeNull();
    expect(shared.getItem('X-NINJA-TOKEN')).toBe('shared-token');
    expect(reload).toHaveBeenCalledTimes(1);
    expect(toastError).not.toHaveBeenCalled();
  });

  test('toasts server message on later 403 errors if reload was canceled', async () => {
    shared.setItem('X-NINJA-TOKEN', 'expired-token');

    const first = makeError(403, { message: 'Invalid token' }, 'expired-token');
    const second = makeError(
      403,
      { message: 'Invalid token' },
      'expired-token'
    );

    await expect(handleResponseError(first)).rejects.toBe(first);
    await expect(handleResponseError(second)).rejects.toBe(second);

    expect(reload).toHaveBeenCalledTimes(1);
    expect(toastError).toHaveBeenCalledTimes(1);
    expect(toastError).toHaveBeenCalledWith('Invalid token');
  });

  test('posts status 401 to host without clearing or reloading in embedded mode', async () => {
    shared.setItem('X-NINJA-TOKEN', 'shared-token');
    tab.setItem('X-EMBED', '1');
    fakeWindow.InvoiceNinjaApp = {
      postMessage: (message) => sent.push(message),
    };

    const error = makeError(403, { message: 'Invalid token' }, 'shared-token');

    await expect(handleResponseError(error)).rejects.toBe(error);

    expect(sent).toHaveLength(1);
    expect(JSON.parse(sent[0])).toMatchObject({
      type: 'error',
      payload: { status: 401 },
    });
    expect(shared.getItem('X-NINJA-TOKEN')).toBe('shared-token');
    expect(reload).not.toHaveBeenCalled();
    expect(toastError).not.toHaveBeenCalled();
  });

  test('does not reload when already signed out and toasts the server message', async () => {
    const error = makeError(403, { message: 'Invalid token' });

    await expect(handleResponseError(error)).rejects.toBe(error);

    expect(reload).not.toHaveBeenCalled();
    expect(toastError).toHaveBeenCalledWith('Invalid token');
  });

  test.each([
    'Invalid secret',
    'Self update is not available',
    'Invalid Microsoft token: audience mismatch.',
    'User access locked',
  ])('toasts exact server message for non-session 403 "%s"', async (msg) => {
    shared.setItem('X-NINJA-TOKEN', 'valid-token');

    const error = makeError(403, { message: msg }, 'valid-token');

    await expect(handleResponseError(error)).rejects.toBe(error);

    expect(toastError).toHaveBeenCalledWith(msg);
    expect(shared.getItem('X-NINJA-TOKEN')).toBe('valid-token');
    expect(reload).not.toHaveBeenCalled();
  });

  test.each([
    ['empty message', { message: '' }],
    ['whitespace message', { message: '   ' }],
    ['missing data', undefined],
    ['null data', null],
    ['HTML body', '<html>403 Forbidden</html>'],
  ])('falls back to unauthorized_action for 403 with %s', async (_l, data) => {
    shared.setItem('X-NINJA-TOKEN', 'valid-token');

    const error = makeError(403, data, 'valid-token');

    await expect(handleResponseError(error)).rejects.toBe(error);

    expect(toastError).toHaveBeenCalledWith('unauthorized_action');
    expect(shared.getItem('X-NINJA-TOKEN')).toBe('valid-token');
    expect(reload).not.toHaveBeenCalled();
  });
});
