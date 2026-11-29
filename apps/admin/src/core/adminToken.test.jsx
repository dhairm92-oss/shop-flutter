import React from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import {
  ADMIN_TOKEN_STORAGE_KEY,
  LEGACY_ADMIN_TOKEN_KEYS,
  loadAdminToken,
  migrateLegacyAdminToken,
  saveAdminToken,
  useAdminToken
} from './adminToken';
import { STORE_TOKEN_KEY, loadAdminToken as loadFromStoreApi } from './storeApi';

describe('shared admin token', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
  });

  it('uses one key for every page, including the store API helpers', () => {
    expect(ADMIN_TOKEN_STORAGE_KEY).toBe('admin_token');
    expect(STORE_TOKEN_KEY).toBe(ADMIN_TOKEN_STORAGE_KEY);
    saveAdminToken('  shared  ');
    expect(localStorage.getItem('admin_token')).toBe('shared');
    expect(loadFromStoreApi()).toBe('shared');
  });

  it('moves a token saved by the Products page (admin_store_token) to the shared key', () => {
    localStorage.setItem('admin_store_token', 'from-products');
    expect(loadAdminToken()).toBe('from-products');
    expect(localStorage.getItem('admin_token')).toBe('from-products');
    expect(localStorage.getItem('admin_store_token')).toBeNull();
  });

  it('moves a token saved by the store pages (store_admin_token) to the shared key', () => {
    localStorage.setItem('store_admin_token', 'from-store');
    expect(loadAdminToken()).toBe('from-store');
    expect(localStorage.getItem('admin_token')).toBe('from-store');
    expect(localStorage.getItem('store_admin_token')).toBeNull();
  });

  it('prefers the Products token when both old names hold a value, and removes both', () => {
    localStorage.setItem('admin_store_token', 'products');
    localStorage.setItem('store_admin_token', 'store');
    expect(migrateLegacyAdminToken()).toBe('products');
    LEGACY_ADMIN_TOKEN_KEYS.forEach((key) => expect(localStorage.getItem(key)).toBeNull());
  });

  it('never replaces a token already saved under the shared key', () => {
    localStorage.setItem('admin_token', 'current');
    localStorage.setItem('store_admin_token', 'old');
    expect(loadAdminToken()).toBe('current');
    expect(localStorage.getItem('store_admin_token')).toBeNull();
  });

  it('ignores blank old values and clears the shared key on an empty save', () => {
    localStorage.setItem('admin_store_token', '   ');
    expect(loadAdminToken()).toBe('');
    expect(localStorage.getItem('admin_token')).toBeNull();
    saveAdminToken('x');
    saveAdminToken('');
    expect(localStorage.getItem('admin_token')).toBeNull();
  });

  it('keeps open pages in step when the token changes elsewhere', () => {
    function Show({ label }) {
      const [token] = useAdminToken();
      return <p>{`${label}:${token}`}</p>;
    }
    render(
      <>
        <Show label="a" />
        <Show label="b" />
      </>
    );
    act(() => {
      saveAdminToken('live');
    });
    expect(screen.getByText('a:live')).toBeTruthy();
    expect(screen.getByText('b:live')).toBeTruthy();

    act(() => {
      localStorage.setItem('admin_token', 'other-tab');
      window.dispatchEvent(new StorageEvent('storage', { key: 'admin_token', newValue: 'other-tab' }));
    });
    expect(screen.getByText('a:other-tab')).toBeTruthy();
  });
});
