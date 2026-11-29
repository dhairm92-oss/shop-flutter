import { ERROR_CODES } from './api';

export const FIELD_MESSAGES = {
  titleAr: 'يرجى إدخال اسم المنتج بالعربية',
  titleEn: 'يرجى إدخال اسم المنتج بالإنجليزية',
  price: 'يجب أن يكون السعر رقماً أكبر من صفر',
  stock: 'يجب أن تكون الكمية عدداً صحيحاً أكبر من أو يساوي صفر',
  categoryId: 'يرجى اختيار التصنيف'
};

export const ERROR_MESSAGES = {
  [ERROR_CODES.NETWORK]: 'تعذر الاتصال بالخادم، تحقق من اتصالك بالإنترنت وحاول مرة أخرى',
  [ERROR_CODES.SERVER]: 'حدث خطأ في الخادم، حاول مرة أخرى لاحقاً',
  [ERROR_CODES.INVALID_CREDENTIALS]: 'البريد الإلكتروني أو كلمة المرور غير صحيحة',
  [ERROR_CODES.NOT_ADMIN]: 'هذا الحساب لا يملك صلاحيات المشرف'
};

const KNOWN_CODES = new Set(Object.values(ERROR_CODES));

function isBlank(value) {
  return String(value ?? '').trim() === '';
}

function isPositiveNumber(value) {
  if (isBlank(value)) return false;
  const number = Number(String(value).trim());
  return Number.isFinite(number) && number > 0;
}

function isWholeNumber(value) {
  return /^\d+$/.test(String(value ?? '').trim());
}

export function validateProductForm(form) {
  const errors = {};
  if (isBlank(form.titleAr)) errors.titleAr = FIELD_MESSAGES.titleAr;
  if (isBlank(form.titleEn)) errors.titleEn = FIELD_MESSAGES.titleEn;
  if (!isPositiveNumber(form.price)) errors.price = FIELD_MESSAGES.price;
  if (!isWholeNumber(form.stock)) errors.stock = FIELD_MESSAGES.stock;
  if (isBlank(form.categoryId)) errors.categoryId = FIELD_MESSAGES.categoryId;
  return errors;
}

export function describeError(error, fallback) {
  const message = error?.message;
  if (ERROR_MESSAGES[message]) return ERROR_MESSAGES[message];
  if (error?.status === 400 && typeof message === 'string' && !KNOWN_CODES.has(message)) {
    return message;
  }
  return fallback;
}
