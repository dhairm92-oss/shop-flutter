import { useCallback, useEffect, useState } from 'react';

// The store admin token (sent as the x-admin-token header) lives in ONE place for every page.
export const ADMIN_TOKEN_STORAGE_KEY = 'admin_token';
// Older pages saved it under these names; whatever is found there is moved to the shared key.
// The first one wins when both hold a value (it is the one the Products page used for uploads).
export const LEGACY_ADMIN_TOKEN_KEYS = ['admin_store_token', 'store_admin_token'];
export const ADMIN_TOKEN_EVENT = 'admin-token-change';

function storage() {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/**
 * Moves a token saved under an old name to the shared key (once), then removes the old names.
 * A token already saved under the shared key is never replaced.
 */
export function migrateLegacyAdminToken() {
  const store = storage();
  if (!store) return '';
  try {
    let current = (store.getItem(ADMIN_TOKEN_STORAGE_KEY) ?? '').trim();
    if (!current) {
      for (const key of LEGACY_ADMIN_TOKEN_KEYS) {
        const legacy = (store.getItem(key) ?? '').trim();
        if (legacy) {
          store.setItem(ADMIN_TOKEN_STORAGE_KEY, legacy);
          current = legacy;
          break;
        }
      }
    }
    LEGACY_ADMIN_TOKEN_KEYS.forEach((key) => store.removeItem(key));
    return current;
  } catch {
    return '';
  }
}

export function loadAdminToken() {
  return migrateLegacyAdminToken();
}

/** Saves (or clears, when empty) the shared token and tells the other open pages. */
export function saveAdminToken(token) {
  const value = typeof token === 'string' ? token.trim() : '';
  const store = storage();
  try {
    if (store) {
      if (value) store.setItem(ADMIN_TOKEN_STORAGE_KEY, value);
      else store.removeItem(ADMIN_TOKEN_STORAGE_KEY);
      LEGACY_ADMIN_TOKEN_KEYS.forEach((key) => store.removeItem(key));
    }
  } catch {
    /* storage unavailable: the token lives in the page state only */
  }
  try {
    window.dispatchEvent(new CustomEvent(ADMIN_TOKEN_EVENT, { detail: value }));
  } catch {
    /* no window: nothing else to tell */
  }
  return value;
}

/**
 * [token, setToken] backed by the shared key. The input keeps what is typed; the saved value
 * is trimmed. Pages update when the token changes in another page or another browser tab.
 */
export function useAdminToken() {
  const [token, setTokenState] = useState(loadAdminToken);

  useEffect(() => {
    const sync = (event) => {
      if (event.type === 'storage' && event.key !== ADMIN_TOKEN_STORAGE_KEY) return;
      const next = event.type === 'storage' ? event.newValue ?? '' : event.detail ?? '';
      setTokenState((prev) => (prev.trim() === next ? prev : next));
    };
    window.addEventListener(ADMIN_TOKEN_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(ADMIN_TOKEN_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const setToken = useCallback((value) => {
    setTokenState(value);
    saveAdminToken(value);
  }, []);

  return [token, setToken];
}
