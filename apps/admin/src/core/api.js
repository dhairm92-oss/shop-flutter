export const SESSION_STORAGE_KEY = 'admin_session';
export const LOGIN_PATH = '/login';

export const ERROR_CODES = {
  NETWORK: 'NETWORK_ERROR',
  SERVER: 'SERVER_ERROR',
  INVALID_CREDENTIALS: 'INVALID_CREDENTIALS',
  NOT_ADMIN: 'NOT_ADMIN',
  INVALID_RESPONSE: 'INVALID_RESPONSE',
  REQUEST_FAILED: 'REQUEST_FAILED'
};

const API_BASE_URL = import.meta.env?.VITE_API_URL ?? '';

let unauthorizedHandler = null;

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export function isAuthFailure(error) {
  return error?.status === 401 || error?.status === 403;
}

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = typeof handler === 'function' ? handler : null;
  return () => {
    if (unauthorizedHandler === handler) unauthorizedHandler = null;
  };
}

function redirectToLogin() {
  try {
    if (window.location.pathname !== LOGIN_PATH) {
      window.history.replaceState(null, '', LOGIN_PATH);
    }
  } catch {
    /* history unavailable: the login screen is still shown by the app state */
  }
}

function handleSessionExpired() {
  clearSession();
  redirectToLogin();
  try {
    unauthorizedHandler?.();
  } catch {
    /* a failing listener must never break the request flow */
  }
}

async function parseBody(response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

function errorFromResponse(response, data) {
  if (response.status >= 500) {
    return new ApiError(ERROR_CODES.SERVER, response.status);
  }
  return new ApiError(data?.message ?? ERROR_CODES.REQUEST_FAILED, response.status);
}

export async function request(path, options = {}) {
  const { jwt, body, headers, ...rest } = options;
  const finalHeaders = { 'Content-Type': 'application/json', ...headers };
  if (jwt) {
    finalHeaders.Authorization = `Bearer ${jwt}`;
  }

  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...rest,
      headers: finalHeaders,
      body: body === undefined ? undefined : JSON.stringify(body)
    });
  } catch {
    throw new ApiError(ERROR_CODES.NETWORK, 0);
  }

  const data = await parseBody(response);
  if (!response.ok) {
    const error = errorFromResponse(response, data);
    if (jwt && isAuthFailure(error)) handleSessionExpired();
    throw error;
  }
  return data;
}

function toLoginError(error) {
  if (!(error instanceof ApiError)) return new ApiError(ERROR_CODES.NETWORK, 0);
  if (error.status === 0 || error.status >= 500) return error;
  return new ApiError(ERROR_CODES.INVALID_CREDENTIALS, error.status);
}

export async function login(email, password) {
  let data;
  try {
    data = await request('/api/auth/login', {
      method: 'POST',
      body: { email, password }
    });
  } catch (error) {
    throw toLoginError(error);
  }
  const jwt = data?.token ?? data?.accessToken;
  if (!jwt) {
    throw new ApiError(ERROR_CODES.INVALID_RESPONSE, 500);
  }
  const user = data.user ?? null;
  if (user?.role !== 'ADMIN') {
    throw new ApiError(ERROR_CODES.NOT_ADMIN, 403);
  }
  return { jwt, user };
}

export function loadSession() {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && parsed.jwt ? parsed : null;
  } catch {
    return null;
  }
}

export function saveSession(session) {
  try {
    localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch {
    /* storage unavailable: the session lives in memory only */
  }
}

export function clearSession() {
  try {
    localStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    /* nothing to clear */
  }
}
