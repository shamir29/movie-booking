import { useAppStore } from '@/store/useAppStore';

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1';

export const WS_BASE_URL =
  process.env.NEXT_PUBLIC_WS_URL || 'http://localhost:4000';

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly errors?: Record<string, string[]>,
    public readonly code?: string,
    public readonly requestId?: string,
  ) {
    super(message);
  }
}

let refreshInFlight: Promise<boolean> | null = null;

async function refreshAccessToken(): Promise<boolean> {
  if (!refreshInFlight) {
    refreshInFlight = fetch(`${API_BASE_URL}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
    })
      .then((r) => r.ok)
      .catch(() => false)
      .finally(() => {
        refreshInFlight = null;
      });
  }
  return refreshInFlight;
}

const PUBLIC_PATHS = ['/', '/login', '/signup', '/forgot-password', '/reset-password', '/verify-email', '/showtimes'];

function redirectToLoginIfProtected(): void {
  if (typeof window === 'undefined') return;
  useAppStore.getState().setUser(null);
  const path = window.location.pathname;
  const isPublic =
    PUBLIC_PATHS.includes(path) ||
    path.startsWith('/movies/') ||
    path.startsWith('/shows/');
  if (!isPublic && path !== '/login') {
    window.location.assign(`/login?redirect=${encodeURIComponent(path)}`);
  }
}

async function rawFetch<T>(
  path: string,
  options: RequestInit = {},
  retryOn401 = true,
): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });

  if (res.status === 401 && retryOn401 && !path.startsWith('/auth/')) {
    const refreshed = await refreshAccessToken();
    if (refreshed) {
      return rawFetch<T>(path, options, false);
    }
    redirectToLoginIfProtected();
  }

  if (!res.ok) {
    let payload: {
      message?: string;
      code?: string;
      requestId?: string;
      details?: Record<string, string[]>;
      errors?: Record<string, string[]>;
    } = {};
    try {
      payload = (await res.json()) as typeof payload;
    } catch {
      // ignore non-JSON error body
    }
    const fieldErrors = payload.details ?? payload.errors;
    throw new ApiError(
      payload.message || `Request failed (${res.status})`,
      res.status,
      fieldErrors,
      payload.code,
      payload.requestId,
    );
  }

  if (res.status === 204) {
    return undefined as T;
  }

  return (await res.json()) as T;
}

export const api = {
  get: <T>(path: string, signal?: AbortSignal) =>
    rawFetch<T>(path, { method: 'GET', signal }),
  post: <T>(
    path: string,
    body?: unknown,
    headers?: Record<string, string>,
    signal?: AbortSignal,
  ) =>
    rawFetch<T>(path, {
      method: 'POST',
      body: body !== undefined ? JSON.stringify(body) : undefined,
      headers,
      signal,
    }),
  patch: <T>(path: string, body?: unknown, signal?: AbortSignal) =>
    rawFetch<T>(path, {
      method: 'PATCH',
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal,
    }),
  put: <T>(path: string, body?: unknown, signal?: AbortSignal) =>
    rawFetch<T>(path, {
      method: 'PUT',
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal,
    }),
};