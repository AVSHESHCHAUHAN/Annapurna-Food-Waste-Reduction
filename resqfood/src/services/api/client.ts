import { ENV } from '../../config/env';
import { secureStorage } from '../storage/secureStorage';
import { AUTH_TOKEN_KEY } from '../../constants/storageKeys';
import type { ApiError } from '../../types';

/**
 * The single place the app talks to the network.
 *
 * Screens never call fetch directly — they call an api module, which calls
 * this. That keeps auth headers, base URL and error shaping in one file
 * instead of scattered through the UI.
 */

const TIMEOUT_MS = 15000;

function buildUrl(path: string) {
  const base = ENV.API_BASE_URL.replace(/\/$/, '');
  const version = ENV.API_VERSION ? `/${ENV.API_VERSION}` : '';
  const suffix = path.startsWith('/') ? path : `/${path}`;
  return `${base}${version}${suffix}`;
}

export class HttpError extends Error implements ApiError {
  status?: number;
  field?: string;
  constructor(message: string, status?: number, field?: string) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.field = field;
  }
}

type RequestOptions = {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  /** Skip the Authorization header (used by login/register). */
  anonymous?: boolean;
};

export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  if (!ENV.API_BASE_URL) {
    throw new HttpError('No backend is configured yet. Turn on demo mode or set EXPO_PUBLIC_API_BASE_URL.');
  }

  const { method = 'GET', body, anonymous = false } = options;

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (!anonymous) {
    const token = await secureStorage.get(AUTH_TOKEN_KEY);
    if (token) headers.Authorization = `Bearer ${token}`;
  }

  // fetch has no native timeout; without this a dead server hangs the UI.
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  let response: Response;
  try {
    response = await fetch(buildUrl(path), {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });
  } catch (err) {
    clearTimeout(timer);
    if ((err as Error).name === 'AbortError') {
      throw new HttpError('The server took too long to respond. Check your connection and try again.');
    }
    throw new HttpError("Can't reach the server. Check your connection and try again.");
  }
  clearTimeout(timer);

  const text = await response.text();
  const payload = text ? safeParse(text) : null;

  if (!response.ok) {
    const record = payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : null;
    const message =
      (record && 'message' in record && String(record.message)) || defaultMessageFor(response.status);
    const field = record && 'field' in record ? String(record.field) : undefined;
    throw new HttpError(message, response.status, field);
  }

  return payload as T;
}

function safeParse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function defaultMessageFor(status: number): string {
  if (status === 401) return 'Your session has expired. Please sign in again.';
  if (status === 403) return "You don't have access to that.";
  if (status === 404) return "We couldn't find what you were looking for.";
  if (status === 409) return 'That already exists.';
  if (status >= 500) return 'Something went wrong on our side. Please try again.';
  return 'Something went wrong. Please try again.';
}
