export const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:4000').replace(/\/+$/, '');
export const PLATFORM_ID = import.meta.env.VITE_PLATFORM_ID || 'learn-gurukulsetu';
export const PLATFORM_NAME = import.meta.env.VITE_PLATFORM_NAME || 'GurukulSetu Learning';

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(status: number, message: string, code = 'ERROR') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

type SessionReplacedHandler = (message: string) => void;
let sessionReplacedHandler: SessionReplacedHandler | null = null;

export function setSessionReplacedHandler(handler: SessionReplacedHandler | null) {
  sessionReplacedHandler = handler;
}

export async function apiFetch<T = unknown>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers || {});
  headers.set('X-Platform-Id', PLATFORM_ID);
  if (options.body && !(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers,
    credentials: 'include',
  });

  const text = await res.text();
  let data: Record<string, unknown> = {};
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { message: text };
    }
  }

  if (!res.ok) {
    const code = String(data.code || 'ERROR');
    const message = String(data.message || `Request failed (${res.status})`);
    if (res.status === 401 && code === 'SESSION_REPLACED' && sessionReplacedHandler) {
      sessionReplacedHandler(message);
    }
    throw new ApiError(res.status, message, code);
  }

  return data as T;
}
