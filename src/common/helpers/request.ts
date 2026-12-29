/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import axios, { AxiosError, AxiosRequestConfig, Method } from 'axios';
import { defaultHeaders } from '$app/common/queries/common/headers';
import { checkJsonObject } from '../helpers';
import { $refetch } from '../hooks/useRefetch';
import { ValidationBag } from '../interfaces/validation-bag';
import {
  clearTabCompany,
  currentToken,
  hasTabCompany,
} from './company-session';
import { isEmbedded, postToHost } from './embed';
import { clearLocalStorage } from './local-storage';
import { toast } from './toast/toast';

const client = axios.create();

// Create a client without interceptors
const noInterceptClient = axios.create();

const SESSION_EXPIRED_403_MESSAGES = new Set([
  'invalid token',
  'user inactive',
]);

function getResponseErrorMessage(
  error: AxiosError<ValidationBag>
): string | null {
  const message = error.response?.data?.message;

  if (typeof message !== 'string') {
    return null;
  }

  const trimmed = message.trim();

  return trimmed.length > 0 ? trimmed : null;
}

function getRequestToken(error: AxiosError<ValidationBag>): string | null {
  const headers = error.config?.headers ?? error.response?.config?.headers;

  if (!headers) {
    return null;
  }

  let raw: unknown;

  if (typeof headers.get === 'function') {
    raw = headers.get('X-Api-Token');
  } else {
    const key = Object.keys(headers).find(
      (name) => name.toLowerCase() === 'x-api-token'
    );
    raw = key ? (headers as Record<string, unknown>)[key] : undefined;
  }

  return typeof raw === 'string' && raw.length > 0 ? raw : null;
}

export function handleResponseError(error: AxiosError<ValidationBag>) {
  const url = error.response?.config.url;

  if (error.code === 'ERR_NETWORK') {
    toast.error('server_not_reachable');
    return Promise.reject(error);
  }

  if (url?.endsWith('/api/v1/login') && error.response?.status === 401) {
    return Promise.reject(error);
  }

  if (
    url?.includes('einvoice/peppol/setup') &&
    error.response?.status === 401
  ) {
    return Promise.reject(error);
  }

  if (
    url?.includes('einvoice') &&
    (error.response?.status === 401 ||
      error.response?.status === 403 ||
      error.response?.status === 404)
  ) {
    console.error(error);
    return;
  }

  if (
    url?.endsWith('/api/v1/einvoice/token/update') &&
    error.response?.status === 500
  ) {
    return Promise.reject(error);
  }

  if (error.response?.status === 403) {
    const responseMessage = getResponseErrorMessage(error);
    const isSessionEnded =
      responseMessage !== null &&
      SESSION_EXPIRED_403_MESSAGES.has(responseMessage.toLowerCase());

    if (isSessionEnded) {
      if (isEmbedded()) {
        postToHost('error', { status: 401 });

        return Promise.reject(error);
      }

      const activeToken = currentToken();

      if (activeToken) {
        const requestToken = getRequestToken(error);

        if (requestToken && requestToken !== activeToken) {
          return Promise.reject(error);
        }

        if (hasTabCompany()) {
          clearTabCompany();
        } else {
          clearLocalStorage();
        }

        window.location.reload();

        return Promise.reject(error);
      }
    }

    toast.error(responseMessage || 'unauthorized_action');

    return Promise.reject(error);
  }

  if (error.response?.status === 429 || error.response?.status === 401) {
    // Embedded, a reload would boot with the same token and fail the same
    // way, forever. A 401 is a sign-in the host app must answer; a 429 is
    // only a moment's rate limit, so the page carries on.
    if (isEmbedded()) {
      if (error.response.status === 401) {
        postToHost('error', { status: 401 });
      } else {
        toast.error('error_title');
      }

      return Promise.reject(error);
    }

    window.location.reload();
    clearLocalStorage();
  }

  if (error.response?.status === 404) {
    toast.error('record_not_found');
    return Promise.reject(error);
  }

  if (
    error.response?.status &&
    error.response.status !== 412 &&
    error.response.status !== 422 &&
    error.response.status > 399 &&
    error.response.status < 500
  ) {
    toast.error(error.response?.data.message || 'error_title');
  }

  if (error.response?.status && error.response.status >= 500) {
    toast.error('error_title');
  }

  if (error.response?.status === 409) {
    toast.processing();
  }

  if (error.response?.status === 422) {
    window.dispatchEvent(
      new CustomEvent('display.error.toaster', {
        detail: {
          error,
        },
      })
    );
  }

  console.error(error);

  return Promise.reject(error);
}

client.interceptors.response.use((response) => {
  const payload = checkJsonObject(response.config.data);
  const requestMethod = response.config.method;

  if (response.config?.headers?.['X-Api-Password'] !== undefined) {
    window.dispatchEvent(new CustomEvent('reset.password.required'));
  }

  if (
    requestMethod === 'put' ||
    (requestMethod === 'post' && payload?.action === 'delete') ||
    requestMethod === 'delete'
  ) {
    $refetch(['activities']);
  }

  return response;
}, handleResponseError);

export function request(
  method: Method,
  url: string,
  data?: any,
  config?: AxiosRequestConfig & { skipIntercept?: boolean }
) {
  const axiosClient = config?.skipIntercept ? noInterceptClient : client;

  return axiosClient({
    method,
    url,
    data,
    ...config,
    headers: { ...defaultHeaders(), ...config?.headers },
    signal: config?.signal,
  });
}
