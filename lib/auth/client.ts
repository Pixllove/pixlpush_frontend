import type { ApiError, ApiErrorBody } from '@/types/auth';
import { getViewerTimezone } from '@/lib/timezone';
import {
  isProjectUnavailableError,
  PROJECT_UNAVAILABLE_EVENT,
  projectIdFromRequest,
} from '@/lib/projects/unavailable';

/**
 * Browser-side client. It only ever talks to this app's own /api/auth/* route
 * handlers, never to Fastify directly, so the access token stays in an httpOnly
 * cookie that JavaScript cannot read.
 */

function normalizeError(status: number, body: unknown): ApiError {
  const error = (body as ApiErrorBody | undefined)?.error;

  if (!error) {
    return { status, code: 'UNKNOWN', message: 'Something went wrong. Please try again.' };
  }

  // A 422 carries per-field messages; map them onto form field names so
  // react-hook-form can show them next to the right input.
  const fieldErrors = Array.isArray(error.details) ? error.details.reduce<Record<string, string>>((acc, detail) => {
    if (detail.path && !acc[detail.path]) acc[detail.path] = detail.message;
    return acc;
  }, {}) : undefined;

  return {
    status,
    code: error.code,
    message: error.message,
    ...(error.details !== undefined ? { details: error.details } : {}),
    ...(fieldErrors && Object.keys(fieldErrors).length > 0 ? { fieldErrors } : {}),
  };
}

/**
 * Shared across every in-flight request, so N simultaneous 401s trigger exactly
 * one refresh and all of them await the same result.
 */
let refreshInFlight: Promise<RefreshOutcome> | null = null;

type AuthRequestOptions = { signal?: AbortSignal };

/** `expired` is the only outcome that means the user is signed out. */
type RefreshOutcome = 'ok' | 'expired' | 'error';

function refreshOnce(): Promise<RefreshOutcome> {
  refreshInFlight ??= fetch('/api/auth/refresh', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'same-origin',
  })
    .then((response): RefreshOutcome => (response.ok ? 'ok' : response.status === 401 ? 'expired' : 'error'))
    // Offline or the server is restarting: not evidence of a dead session.
    .catch((): RefreshOutcome => 'error')
    .finally(() => {
      refreshInFlight = null;
    });

  return refreshInFlight;
}

/**
 * The session is gone for good, so a signed-in page has nothing left to show.
 * Public pages (invitation, verify email) also ask /me while signed out and
 * must stay where they are.
 */
function leaveIfSignedOut(): void {
  const { pathname, search } = window.location;
  if (!pathname.startsWith('/dashboard')) return;
  window.location.assign(`/login?redirect=${encodeURIComponent(pathname + search)}`);
}

async function rawRequest(path: string, body?: unknown, base = '/api/auth', method?: string, options?: AuthRequestOptions): Promise<Response> {
  // A string body is a raw file (CSV user import). FormData must keep the
  // browser-generated multipart boundary, so it intentionally has no content type header.
  const isFile = typeof body === 'string';
  const isMultipart = typeof FormData !== 'undefined' && body instanceof FormData;
  return fetch(`${base}${path}`, {
    method: method ?? (body === undefined ? 'GET' : 'POST'),
    headers: {
      ...(isMultipart ? {} : { 'Content-Type': isFile ? 'text/csv' : 'application/json' }),
      'X-User-Timezone': getViewerTimezone(),
    },
    body: body === undefined ? undefined : isFile || isMultipart ? body as BodyInit : JSON.stringify(body),
    // Same-origin, but explicit so the session cookies are always sent.
    credentials: 'same-origin',
    signal: options?.signal,
  });
}

/** Paths that must never trigger a refresh, or the retry could recurse. */
const NO_REFRESH = ['/refresh', '/login', '/google', '/logout', '/signup', '/mfa/login/verify'];

export async function authRequest<T>(path: string, body?: unknown, base?: string, method?: string, options?: AuthRequestOptions): Promise<T> {
  let response: Response;

  try {
    response = await rawRequest(path, body, base, method, options);

    // Retry at most once, and never for the endpoints that establish or end a
    // session - that is what keeps this from looping.
    if (response.status === 401 && !NO_REFRESH.includes(path)) {
      const outcome = await refreshOnce();
      if (outcome === 'ok') response = await rawRequest(path, body, base, method, options);
      else if (outcome === 'expired') leaveIfSignedOut();
    }
  } catch {
    if (options?.signal?.aborted) throw { status: 0, code: 'ABORTED', message: 'Request stopped.' } satisfies ApiError;
    throw { status: 0, code: 'NETWORK_ERROR', message: 'Cannot reach the server. Check your connection.' } satisfies ApiError;
  }

  const payload = await response.json().catch(() => undefined);

  if (!response.ok) {
    const error = normalizeError(response.status, payload);
    if (isProjectUnavailableError(error) && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(PROJECT_UNAVAILABLE_EVENT, {
        detail: {
          projectId: projectIdFromRequest(base, path),
          code: error.code,
        },
      }));
    }
    throw error;
  }

  // 204 No Content: success with no payload.
  return (payload as { data: T } | undefined)?.data as T;
}

/** True for failures that will never succeed on retry. */
export function isPermanentAuthError(error: unknown): boolean {
  const status = (error as ApiError)?.status;
  return status === 400 || status === 401 || status === 403 || status === 409 || status === 422;
}
