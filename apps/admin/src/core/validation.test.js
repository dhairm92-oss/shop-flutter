import { describe, it, expect } from 'vitest';
import { ApiError, ERROR_CODES } from './api';
import { ERROR_MESSAGES, FIELD_MESSAGES, describeError, validateProductForm } from './validation';

function validForm(overrides = {}) {
  return {
    titleAr: 'قميص',
    titleEn: 'Shirt',
    price: '120.5',
    stock: '4',
    categoryId: 'cat-1',
    ...overrides
  };
}

describe('validateProductForm', () => {
  it('accepts a valid form', () => {
    expect(validateProductForm(validForm())).toEqual({});
  });

  it('accepts a zero stock', () => {
    expect(validateProductForm(validForm({ stock: '0' }))).toEqual({});
  });

  it.each(['', '   ', '0', '-5', 'abc', 'NaN', 'Infinity'])('rejects price %j', (price) => {
    expect(validateProductForm(validForm({ price })).price).toBe(FIELD_MESSAGES.price);
  });

  it.each(['', '-1', '1.5', 'abc', '1e2'])('rejects stock %j', (stock) => {
    expect(validateProductForm(validForm({ stock })).stock).toBe(FIELD_MESSAGES.stock);
  });

  it('rejects empty names next to each field', () => {
    const errors = validateProductForm(validForm({ titleAr: '  ', titleEn: '' }));
    expect(errors.titleAr).toBe(FIELD_MESSAGES.titleAr);
    expect(errors.titleEn).toBe(FIELD_MESSAGES.titleEn);
  });

  it('rejects a missing category', () => {
    expect(validateProductForm(validForm({ categoryId: '' })).categoryId).toBe(FIELD_MESSAGES.categoryId);
  });
});

describe('describeError', () => {
  it('maps network failures to a distinct message', () => {
    const error = new ApiError(ERROR_CODES.NETWORK, 0);
    expect(describeError(error, 'fallback')).toBe(ERROR_MESSAGES[ERROR_CODES.NETWORK]);
  });

  it('maps server errors to a distinct message', () => {
    const error = new ApiError(ERROR_CODES.SERVER, 503);
    expect(describeError(error, 'fallback')).toBe(ERROR_MESSAGES[ERROR_CODES.SERVER]);
  });

  it('maps wrong credentials to a distinct message', () => {
    const error = new ApiError(ERROR_CODES.INVALID_CREDENTIALS, 401);
    expect(describeError(error, 'fallback')).toBe(ERROR_MESSAGES[ERROR_CODES.INVALID_CREDENTIALS]);
  });

  it('shows the backend validation message on 400', () => {
    const error = new ApiError('price must be greater than 0', 400);
    expect(describeError(error, 'fallback')).toBe('price must be greater than 0');
  });

  it('uses the fallback for unknown errors', () => {
    expect(describeError(new ApiError(ERROR_CODES.REQUEST_FAILED, 404), 'fallback')).toBe('fallback');
    expect(describeError(undefined, 'fallback')).toBe('fallback');
  });
});
