import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  ApiError,
  ERROR_CODES,
  LOGIN_PATH,
  SESSION_STORAGE_KEY,
  login,
  request,
  setUnauthorizedHandler
} from './api';

function reply(status, body) {
  return { ok: status < 400, status, json: async () => body };
}

function seedSession() {
  localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify({ jwt: crypto.randomUUID() }));
}

async function catchError(promise) {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  return null;
}

describe('request', () => {
  let handler;
  let unsubscribe;

  beforeEach(() => {
    localStorage.clear();
    window.history.replaceState(null, '', '/');
    handler = vi.fn();
    unsubscribe = setUnauthorizedHandler(handler);
  });

  afterEach(() => {
    unsubscribe();
    vi.restoreAllMocks();
  });

  it.each([401, 403])('clears the session and redirects to /login on %i', async (status) => {
    seedSession();
    globalThis.fetch = vi.fn(async () => reply(status, { message: 'DENIED' }));

    const error = await catchError(request('/api/products', { jwt: crypto.randomUUID() }));

    expect(error).toBeInstanceOf(ApiError);
    expect(error.status).toBe(status);
    expect(localStorage.getItem(SESSION_STORAGE_KEY)).toBeNull();
    expect(window.location.pathname).toBe(LOGIN_PATH);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('keeps the session when the request was not authenticated', async () => {
    seedSession();
    globalThis.fetch = vi.fn(async () => reply(401, { message: 'NO' }));

    await catchError(request('/api/auth/login', { method: 'POST' }));

    expect(localStorage.getItem(SESSION_STORAGE_KEY)).not.toBeNull();
    expect(handler).not.toHaveBeenCalled();
  });

  it('reports network failures with a distinct code', async () => {
    globalThis.fetch = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });

    const error = await catchError(request('/api/products'));

    expect(error.message).toBe(ERROR_CODES.NETWORK);
    expect(error.status).toBe(0);
  });

  it('reports server errors with a distinct code and keeps the session', async () => {
    seedSession();
    globalThis.fetch = vi.fn(async () => reply(503, { message: 'internal detail' }));

    const error = await catchError(request('/api/products', { jwt: crypto.randomUUID() }));

    expect(error.message).toBe(ERROR_CODES.SERVER);
    expect(error.status).toBe(503);
    expect(localStorage.getItem(SESSION_STORAGE_KEY)).not.toBeNull();
    expect(handler).not.toHaveBeenCalled();
  });

  it('survives a throwing unauthorized handler', async () => {
    seedSession();
    setUnauthorizedHandler(() => {
      throw new Error('listener failure');
    });
    globalThis.fetch = vi.fn(async () => reply(401, null));

    const error = await catchError(request('/api/products', { jwt: crypto.randomUUID() }));

    expect(error.status).toBe(401);
  });
});

describe('login', () => {
  beforeEach(() => {
    localStorage.clear();
    window.history.replaceState(null, '', '/');
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('accepts an ADMIN user', async () => {
    const token = crypto.randomUUID();
    globalThis.fetch = vi.fn(async () =>
      reply(200, { accessToken: token, user: { id: 'usr-3', role: 'ADMIN' } })
    );

    const session = await login('admin@fashionstore.com', crypto.randomUUID());

    expect(session.jwt).toBe(token);
    expect(session.user.role).toBe('ADMIN');
  });

  it('rejects a CUSTOMER user and stores no session', async () => {
    globalThis.fetch = vi.fn(async () =>
      reply(200, { accessToken: crypto.randomUUID(), user: { id: 'usr-1', role: 'CUSTOMER' } })
    );

    const error = await catchError(login('user@example.com', crypto.randomUUID()));

    expect(error.message).toBe(ERROR_CODES.NOT_ADMIN);
    expect(localStorage.getItem(SESSION_STORAGE_KEY)).toBeNull();
  });

  it('rejects a response without a user role', async () => {
    globalThis.fetch = vi.fn(async () => reply(200, { accessToken: crypto.randomUUID() }));

    const error = await catchError(login('a@b.co', crypto.randomUUID()));

    expect(error.message).toBe(ERROR_CODES.NOT_ADMIN);
  });

  it('rejects a response without a token', async () => {
    globalThis.fetch = vi.fn(async () => reply(200, { user: { role: 'ADMIN' } }));

    const error = await catchError(login('a@b.co', crypto.randomUUID()));

    expect(error.message).toBe(ERROR_CODES.INVALID_RESPONSE);
  });

  it('maps wrong credentials to INVALID_CREDENTIALS', async () => {
    globalThis.fetch = vi.fn(async () => reply(401, { message: 'Bad password' }));

    const error = await catchError(login('a@b.co', crypto.randomUUID()));

    expect(error.message).toBe(ERROR_CODES.INVALID_CREDENTIALS);
    expect(window.location.pathname).toBe('/');
  });

  it('keeps network and server failures distinct from wrong credentials', async () => {
    globalThis.fetch = vi.fn(async () => {
      throw new TypeError('offline');
    });
    const networkError = await catchError(login('a@b.co', crypto.randomUUID()));

    globalThis.fetch = vi.fn(async () => reply(500, {}));
    const serverError = await catchError(login('a@b.co', crypto.randomUUID()));

    expect(networkError.message).toBe(ERROR_CODES.NETWORK);
    expect(serverError.message).toBe(ERROR_CODES.SERVER);
  });
});
