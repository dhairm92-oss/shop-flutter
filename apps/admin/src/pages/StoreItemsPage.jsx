import React, { useCallback, useEffect, useState } from 'react';
import {
  FILE_TOO_LARGE_CODE,
  createStoreItem,
  deleteStoreItem,
  extractItem,
  listStoreCategories,
  listStoreItems,
  loadAdminToken,
  resolveImageUrl,
  saveAdminToken,
  updateStoreItem,
  uploadStoreImage
} from '../core/storeApi';

const LOAD_ERROR = 'تعذر تحميل عناصر المتجر، حاول مرة أخرى';
const ACTION_ERROR = 'تعذر إتمام العملية، حاول مرة أخرى';
const UPLOAD_ERROR = 'تعذر رفع الصورة، حاول مرة أخرى';
const FILE_TOO_LARGE_ERROR = 'حجم الصورة كبير جداً، الحد الأقصى المسموح به هو 10 ميجابايت';
const INVALID_FORM = 'يرجى إدخال الشعار والسعر';

export const MAX_IMAGE_DIMENSION = 1600;
export const JPEG_QUALITY = 0.85;
const IMAGE_LOAD_TIMEOUT_MS = 4000;

const COLORS = {
  success: '#0C9409',
  error: '#ED1010'
};

const EMPTY_FORM = { regularFitSlogan: '', price: '', category: '', imageUrl: '' };
const ITEM_KEYS = [
  'id',
  'regularFitSlogan',
  'price',
  'category',
  'image',
  'imageUrl',
  'createdAt'
];

const FIELD_CLASS =
  'w-full px-3 py-2 border rounded-lg bg-white dark:bg-slate-700 border-slate-300 dark:border-slate-600 text-sm focus:ring-2 focus:ring-blue-600 outline-none';
const PRIMARY_BUTTON_CLASS =
  'text-white font-medium py-2 px-4 rounded-lg text-sm transition disabled:opacity-60 hover:opacity-90';
const SECONDARY_BUTTON_CLASS =
  'border border-slate-300 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-700 font-medium py-2 px-4 rounded-lg text-sm transition';
const CARD_CLASS =
  'bg-white dark:bg-slate-800 rounded-xl shadow-sm border border-slate-200 dark:border-slate-700 overflow-hidden';
const HEAD_CLASS = 'bg-slate-50 dark:bg-slate-700/50 text-slate-500 dark:text-slate-400';
const ROW_CLASS = 'hover:bg-slate-50 dark:hover:bg-slate-800/40';
const LINK_BUTTON_CLASS = 'text-blue-600 dark:text-blue-400 hover:underline text-xs font-semibold';
const DELETE_BUTTON_CLASS = 'text-rose-600 hover:underline text-xs font-semibold';

function fileTypeOf(file) {
  return typeof file?.type === 'string' ? file.type : '';
}

function jpegFileName(name) {
  const original = typeof name === 'string' && name ? name : 'image';
  const withoutExtension = original.replace(/\.[^./\\]+$/, '');
  return `${withoutExtension || 'image'}.jpg`;
}

function revokeObjectUrl(url) {
  try {
    if (url && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(url);
    }
  } catch {
    /* nothing else to release */
  }
}

function loadImageElement(file) {
  return new Promise((resolve, reject) => {
    if (typeof Image === 'undefined') {
      reject(new Error('IMAGE_UNAVAILABLE'));
      return;
    }
    if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
      reject(new Error('OBJECT_URL_UNAVAILABLE'));
      return;
    }

    let objectUrl;
    try {
      objectUrl = URL.createObjectURL(file);
    } catch {
      reject(new Error('OBJECT_URL_UNAVAILABLE'));
      return;
    }

    const image = new Image();
    let settled = false;
    const finish = (callback) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      callback();
    };
    const timer = setTimeout(() => {
      finish(() => {
        revokeObjectUrl(objectUrl);
        reject(new Error('IMAGE_LOAD_TIMEOUT'));
      });
    }, IMAGE_LOAD_TIMEOUT_MS);

    image.onload = () => {
      finish(() => resolve({ image, objectUrl }));
    };
    image.onerror = () => {
      finish(() => {
        revokeObjectUrl(objectUrl);
        reject(new Error('IMAGE_DECODE_FAILED'));
      });
    };

    try {
      image.src = objectUrl;
    } catch {
      finish(() => {
        revokeObjectUrl(objectUrl);
        reject(new Error('IMAGE_DECODE_FAILED'));
      });
    }
  });
}

async function loadImageSource(file) {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      if (bitmap && bitmap.width && bitmap.height) {
        return {
          source: bitmap,
          width: Number(bitmap.width),
          height: Number(bitmap.height),
          release: () => {
            try {
              bitmap.close?.();
            } catch {
              /* already released */
            }
          }
        };
      }
      try {
        bitmap?.close?.();
      } catch {
        /* already released */
      }
    } catch {
      /* fall back to an image element */
    }
  }

  const { image, objectUrl } = await loadImageElement(file);
  return {
    source: image,
    width: Number(image.naturalWidth || image.width || 0),
    height: Number(image.naturalHeight || image.height || 0),
    release: () => revokeObjectUrl(objectUrl)
  };
}

function canvasToBlob(canvas, type, quality) {
  return new Promise((resolve) => {
    if (!canvas || typeof canvas.toBlob !== 'function') {
      resolve(null);
      return;
    }
    try {
      canvas.toBlob((blob) => resolve(blob ?? null), type, quality);
    } catch {
      resolve(null);
    }
  });
}

export async function compressImageFile(file, maxDimension = MAX_IMAGE_DIMENSION, quality = JPEG_QUALITY) {
  if (!file || !fileTypeOf(file).startsWith('image/')) return file;

  let loaded = null;
  try {
    loaded = await loadImageSource(file);
    const { source, width, height, release } = loaded;
    const longest = Math.max(width, height);
    if (!longest || longest <= maxDimension) {
      release();
      return file;
    }

    const scale = maxDimension / longest;
    const targetWidth = Math.max(1, Math.round(width * scale));
    const targetHeight = Math.max(1, Math.round(height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;

    let context = null;
    try {
      context = canvas.getContext('2d');
    } catch {
      context = null;
    }
    if (!context) {
      release();
      return file;
    }

    context.drawImage(source, 0, 0, targetWidth, targetHeight);
    const blob = await canvasToBlob(canvas, 'image/jpeg', quality);
    release();
    if (!blob) return file;

    return new File([blob], jpegFileName(file.name), {
      type: 'image/jpeg',
      lastModified: file.lastModified
    });
  } catch {
    if (loaded) loaded.release();
    return file;
  }
}

function toForm(item) {
  return {
    regularFitSlogan: item.regularFitSlogan ?? '',
    price: String(item.price ?? ''),
    category: item.category ?? '',
    imageUrl: item.imageUrl ?? item.image ?? ''
  };
}

function toPayload(form) {
  return {
    regularFitSlogan: form.regularFitSlogan.trim(),
    price: form.price.trim(),
    category: form.category,
    imageUrl: form.imageUrl.trim()
  };
}

function isValidPayload(payload) {
  return payload.regularFitSlogan !== '' && payload.price !== '';
}

function imageOf(item) {
  return item?.imageUrl || item?.image || '';
}

function pickItemFields(record) {
  if (!record || typeof record !== 'object' || Array.isArray(record)) return {};
  const picked = {};
  for (const key of ITEM_KEYS) {
    const value = record[key];
    if (value !== undefined && value !== null) picked[key] = value;
  }
  return picked;
}

function savedItem(payload, response, fallbackId) {
  const record = pickItemFields(extractItem(response));
  const id = record.id ?? fallbackId;
  if (!id) return null;
  const merged = { ...payload, ...record, id };
  if (merged.imageUrl && !merged.image) merged.image = merged.imageUrl;
  return merged;
}

function upsertItem(items, saved) {
  const exists = items.some((item) => item.id === saved.id);
  if (!exists) return [saved, ...items];
  return items.map((item) => (item.id === saved.id ? { ...item, ...saved } : item));
}

function messageOf(error, fallback) {
  return error?.status ? `${fallback} (${error.message})` : fallback;
}

function uploadErrorText(error) {
  if (
    error?.status === 413 ||
    error?.code === FILE_TOO_LARGE_CODE ||
    error?.message === FILE_TOO_LARGE_CODE
  ) {
    return typeof error?.messageAr === 'string' && error.messageAr.trim() !== ''
      ? error.messageAr
      : FILE_TOO_LARGE_ERROR;
  }
  return messageOf(error, UPLOAD_ERROR);
}

function ItemActions({ item, confirming, onEdit, onAskDelete, onConfirmDelete, onCancelDelete }) {
  if (confirming) {
    return (
      <div className="flex items-center gap-2" role="group" aria-label={`تأكيد حذف ${item.regularFitSlogan}`}>
        <span className="text-xs">هل تريد الحذف؟</span>
        <button type="button" onClick={() => onConfirmDelete(item)} className={DELETE_BUTTON_CLASS}>
          نعم
        </button>
        <button type="button" onClick={onCancelDelete} className={LINK_BUTTON_CLASS}>
          إلغاء
        </button>
      </div>
    );
  }
  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        onClick={() => onEdit(item)}
        aria-label={`تعديل ${item.regularFitSlogan}`}
        className={LINK_BUTTON_CLASS}
      >
        تعديل
      </button>
      <button
        type="button"
        onClick={() => onAskDelete(item.id)}
        aria-label={`حذف ${item.regularFitSlogan}`}
        className={DELETE_BUTTON_CLASS}
      >
        حذف
      </button>
    </div>
  );
}

export default function StoreItemsPage() {
  const [token, setToken] = useState(loadAdminToken);
  const [items, setItems] = useState([]);
  const [categories, setCategories] = useState([]);
  const [error, setError] = useState('');
  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState(null);
  const [confirmingId, setConfirmingId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const [loadedItems, loadedCategories] = await Promise.all([
          listStoreItems(),
          listStoreCategories()
        ]);
        if (!active) return;
        setItems(loadedItems);
        setCategories(loadedCategories);
      } catch (err) {
        if (active) setError(messageOf(err, LOAD_ERROR));
      }
    };
    load();
    return () => {
      active = false;
    };
  }, []);

  const handleTokenChange = (event) => {
    const value = event.target.value;
    setToken(value);
    saveAdminToken(value.trim());
  };

  const updateField = (field) => (event) => {
    setForm((prev) => ({ ...prev, [field]: event.target.value }));
  };

  const resetForm = useCallback(() => {
    setForm(EMPTY_FORM);
    setEditingId(null);
  }, []);

  const startEdit = (item) => {
    setError('');
    setConfirmingId(null);
    setEditingId(item.id);
    setForm(toForm(item));
  };

  const handleImageChange = async (event) => {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;

    setUploading(true);
    setError('');
    try {
      const prepared = await compressImageFile(file);
      const data = await uploadStoreImage(prepared, { token });
      const url = data?.url ?? data?.data?.url;
      if (!url) throw new Error('UPLOAD_URL_MISSING');
      setForm((prev) => ({ ...prev, imageUrl: url }));
    } catch (err) {
      setError(uploadErrorText(err));
    } finally {
      setUploading(false);
      input.value = '';
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (saving || uploading) return;
    const payload = toPayload(form);
    if (!isValidPayload(payload)) {
      setError(INVALID_FORM);
      return;
    }
    setSaving(true);
    setError('');
    const options = { token };
    try {
      const response = editingId
        ? await updateStoreItem(editingId, payload, options)
        : await createStoreItem(payload, options);
      const saved = savedItem(payload, response, editingId);
      if (saved) {
        setItems((prev) => upsertItem(prev, saved));
      }
      resetForm();
      try {
        const refreshed = await listStoreItems();
        setItems(saved ? upsertItem(refreshed, saved) : refreshed);
      } catch (refreshError) {
        if (!saved) throw refreshError;
      }
    } catch (err) {
      setError(messageOf(err, ACTION_ERROR));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (item) => {
    try {
      await deleteStoreItem(item.id, { token });
      setItems((prev) => prev.filter((entry) => entry.id !== item.id));
      if (editingId === item.id) resetForm();
      setError('');
    } catch (err) {
      setError(messageOf(err, ACTION_ERROR));
    } finally {
      setConfirmingId(null);
    }
  };

  return (
    <section aria-label="قسم عناصر المتجر" className="space-y-6">
      <div className={`${CARD_CLASS} p-6 space-y-4`}>
        <div>
          <label htmlFor="store-admin-token" className="block text-sm font-medium mb-1">
            رمز الأدمن
          </label>
          <input
            id="store-admin-token"
            type="password"
            dir="ltr"
            autoComplete="off"
            value={token}
            onChange={handleTokenChange}
            className={FIELD_CLASS}
          />
        </div>

        <h2 className="text-lg font-bold">{editingId ? 'تعديل العنصر' : 'إضافة عنصر جديد'}</h2>
        <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
          <div>
            <label htmlFor="store-item-slogan" className="block text-sm font-medium mb-1">
              الشعار
            </label>
            <input
              id="store-item-slogan"
              type="text"
              value={form.regularFitSlogan}
              onChange={updateField('regularFitSlogan')}
              className={FIELD_CLASS}
            />
          </div>
          <div>
            <label htmlFor="store-item-price" className="block text-sm font-medium mb-1">
              السعر
            </label>
            <input
              id="store-item-price"
              type="text"
              dir="ltr"
              value={form.price}
              onChange={updateField('price')}
              className={FIELD_CLASS}
            />
          </div>
          <div>
            <label htmlFor="store-item-category" className="block text-sm font-medium mb-1">
              التصنيف
            </label>
            <select
              id="store-item-category"
              value={form.category}
              onChange={updateField('category')}
              className={FIELD_CLASS}
            >
              <option value="">بدون تصنيف</option>
              {categories.map((category) => (
                <option key={category.id} value={category.name}>
                  {category.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="store-item-image-url" className="block text-sm font-medium mb-1">
              رابط الصورة
            </label>
            <input
              id="store-item-image-url"
              type="text"
              dir="ltr"
              value={form.imageUrl}
              onChange={updateField('imageUrl')}
              className={FIELD_CLASS}
            />
          </div>

          <div className="md:col-span-2">
            <label htmlFor="store-item-image-file" className="block text-sm font-medium mb-1">
              صورة العنصر
            </label>
            <input
              id="store-item-image-file"
              type="file"
              accept="image/*"
              onChange={handleImageChange}
              disabled={uploading || saving}
              className="block w-full text-sm text-slate-600 dark:text-slate-300"
            />
            {uploading && (
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">جارٍ رفع الصورة...</p>
            )}
          </div>
          <div className="md:col-span-2 flex items-center gap-3">
            {form.imageUrl ? (
              <img
                src={resolveImageUrl(form.imageUrl)}
                alt="معاينة الصورة"
                className="w-16 h-16 rounded object-cover border border-slate-200 dark:border-slate-700"
              />
            ) : (
              <span className="text-xs text-slate-500 dark:text-slate-400">لا توجد صورة</span>
            )}
          </div>

          {error && (
            <p role="alert" className="md:col-span-4 text-sm" style={{ color: COLORS.error }}>
              {error}
            </p>
          )}

          <div className="md:col-span-4 flex gap-2">
            <button
              type="submit"
              disabled={saving || uploading}
              className={PRIMARY_BUTTON_CLASS}
              style={{ backgroundColor: COLORS.success }}
            >
              {editingId ? 'حفظ التعديل' : 'إضافة العنصر'}
            </button>
            {editingId && (
              <button type="button" onClick={resetForm} className={SECONDARY_BUTTON_CLASS}>
                إلغاء التعديل
              </button>
            )}
          </div>
        </form>
      </div>

      <div className={CARD_CLASS}>
        <div className="overflow-x-auto">
          <table className="w-full text-right text-sm">
            <thead className={HEAD_CLASS}>
              <tr>
                <th className="p-3">الشعار</th>
                <th className="p-3">السعر</th>
                <th className="p-3">التصنيف</th>
                <th className="p-3">الصورة</th>
                <th className="p-3">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
              {items.map((item) => (
                <tr key={item.id} className={ROW_CLASS}>
                  <td className="p-3 font-medium">{item.regularFitSlogan}</td>
                  <td className="p-3">{item.price}</td>
                  <td className="p-3">{item.category}</td>
                  <td className="p-3">
                    {imageOf(item) ? (
                      <img
                        src={resolveImageUrl(imageOf(item))}
                        alt={item.regularFitSlogan}
                        className="w-10 h-10 rounded object-cover"
                      />
                    ) : (
                      '-'
                    )}
                  </td>
                  <td className="p-3">
                    <ItemActions
                      item={item}
                      confirming={confirmingId === item.id}
                      onEdit={startEdit}
                      onAskDelete={setConfirmingId}
                      onConfirmDelete={handleDelete}
                      onCancelDelete={() => setConfirmingId(null)}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
