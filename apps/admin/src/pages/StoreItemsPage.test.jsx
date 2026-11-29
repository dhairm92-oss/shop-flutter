import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import StoreItemsPage, { compressImageFile } from './StoreItemsPage';

const API_BASE = 'http://localhost:4000';

function jsonResponse(status, data) {
  return { ok: status >= 200 && status < 300, status, json: async () => data };
}

let items;
let confirmSpy;
let uploadResult;
let uploadHandler;

function installFetch() {
  globalThis.fetch = vi.fn(async (url, init = {}) => {
    const method = init.method ?? 'GET';
    if (method === 'POST' && url.endsWith('/api/admin/uploads')) {
      if (uploadHandler) return uploadHandler(url, init);
      return jsonResponse(uploadResult.status, uploadResult.data);
    }
    if (method === 'GET' && url.endsWith('/api/store/items')) {
      return jsonResponse(200, { items });
    }
    if (method === 'GET' && url.endsWith('/api/store/categories')) {
      return jsonResponse(200, { categories: [{ id: 'c1', name: 'Men' }] });
    }
    if (method === 'POST' && url.endsWith('/api/admin/store/items')) {
      const payload = JSON.parse(init.body);
      const created = { id: `i${items.length + 1}`, ...payload };
      items = [...items, created];
      return jsonResponse(201, { data: created });
    }
    if (method === 'PUT' && url.includes('/api/admin/store/items/')) {
      const id = decodeURIComponent(url.split('/').pop());
      const payload = JSON.parse(init.body);
      items = items.map((item) => (item.id === id ? { ...item, ...payload, id } : item));
      const saved = items.find((item) => item.id === id);
      return jsonResponse(200, { data: saved });
    }
    return jsonResponse(200, { ok: true });
  });
}

function callsWith(method) {
  return globalThis.fetch.mock.calls.filter(([, init]) => (init?.method ?? 'GET') === method);
}

function uploadCalls() {
  return globalThis.fetch.mock.calls.filter(([url]) => url.endsWith('/api/admin/uploads'));
}

function storeItemWrites(method) {
  return globalThis.fetch.mock.calls.filter(
    ([url, init]) => (init?.method ?? 'GET') === method && url.includes('/api/admin/store/items')
  );
}

function choosePicture(name = 'picture.png', type = 'image/png') {
  const file = new File([new Uint8Array([1, 2, 3])], name, { type });
  fireEvent.change(screen.getByLabelText('صورة العنصر'), { target: { files: [file] } });
  return file;
}

function stubLargeImage({ width = 3200, height = 1600 } = {}) {
  const originalImage = globalThis.Image;
  const originalCreate = URL.createObjectURL;
  const originalRevoke = URL.revokeObjectURL;
  const hadToBlob = Object.prototype.hasOwnProperty.call(
    HTMLCanvasElement.prototype,
    'toBlob'
  );
  const originalToBlob = HTMLCanvasElement.prototype.toBlob;
  let canvasRef = null;
  const drawImage = vi.fn();
  const getContextSpy = vi
    .spyOn(HTMLCanvasElement.prototype, 'getContext')
    .mockImplementation(function getContext() {
      canvasRef = this;
      return { drawImage };
    });

  HTMLCanvasElement.prototype.toBlob = function toBlob(callback, type) {
    callback(new Blob(['compressed'], { type }));
  };

  globalThis.Image = class MockImage {
    constructor() {
      this.naturalWidth = width;
      this.naturalHeight = height;
    }

    set src(value) {
      this._src = value;
      if (typeof this.onload === 'function') this.onload();
    }

    get src() {
      return this._src;
    }
  };

  URL.createObjectURL = vi.fn(() => 'blob:mock-image');
  URL.revokeObjectURL = vi.fn();

  return {
    drawImage,
    canvas: () => canvasRef,
    restore() {
      getContextSpy.mockRestore();
      if (hadToBlob) {
        HTMLCanvasElement.prototype.toBlob = originalToBlob;
      } else {
        delete HTMLCanvasElement.prototype.toBlob;
      }
      globalThis.Image = originalImage;
      if (originalCreate) {
        URL.createObjectURL = originalCreate;
      } else {
        delete URL.createObjectURL;
      }
      if (originalRevoke) {
        URL.revokeObjectURL = originalRevoke;
      } else {
        delete URL.revokeObjectURL;
      }
    }
  };
}

describe('StoreItemsPage', () => {
  beforeEach(() => {
    localStorage.clear();
    items = [{ id: 'i1', regularFitSlogan: 'Slim Fit', price: '$20', category: 'Men', image: '' }];
    uploadResult = { status: 200, data: { url: '/images/uploaded.png' } };
    uploadHandler = null;
    installFetch();
    confirmSpy = vi.spyOn(window, 'confirm').mockImplementation(() => true);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('lists the items in a table', async () => {
    render(<StoreItemsPage />);
    expect(await screen.findByText('Slim Fit')).toBeTruthy();
    expect(screen.getByText('$20')).toBeTruthy();
  });

  it('keeps the token in localStorage and sends it as x-admin-token', async () => {
    render(<StoreItemsPage />);
    await screen.findByText('Slim Fit');
    fireEvent.change(screen.getByLabelText('رمز الأدمن'), { target: { value: 'tok' } });
    expect(localStorage.getItem('admin_token')).toBe('tok');
    fireEvent.change(screen.getByLabelText('الشعار'), { target: { value: 'Loose Fit' } });
    fireEvent.change(screen.getByLabelText('السعر'), { target: { value: '$30' } });
    fireEvent.click(screen.getByRole('button', { name: 'إضافة العنصر' }));
    await waitFor(() => expect(callsWith('POST')).toHaveLength(1));
    const [url, init] = callsWith('POST')[0];
    expect(url).toContain('/api/admin/store/items');
    expect(init.headers['x-admin-token']).toBe('tok');
    expect(JSON.parse(init.body).regularFitSlogan).toBe('Loose Fit');
  });

  it('shows a validation error for an empty form', async () => {
    render(<StoreItemsPage />);
    await screen.findByText('Slim Fit');
    fireEvent.click(screen.getByRole('button', { name: 'إضافة العنصر' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(callsWith('POST')).toHaveLength(0);
  });

  it('edits an item with PUT', async () => {
    render(<StoreItemsPage />);
    await screen.findByText('Slim Fit');
    fireEvent.click(screen.getByRole('button', { name: 'تعديل Slim Fit' }));
    expect(screen.getByLabelText('الشعار').value).toBe('Slim Fit');
    fireEvent.change(screen.getByLabelText('الشعار'), { target: { value: 'Slim Fit 2' } });
    fireEvent.click(screen.getByRole('button', { name: 'حفظ التعديل' }));
    await waitFor(() => expect(callsWith('PUT')).toHaveLength(1));
    expect(callsWith('PUT')[0][0]).toContain('/api/admin/store/items/i1');
  });

  it('deletes after the inline confirmation without window.confirm', async () => {
    render(<StoreItemsPage />);
    await screen.findByText('Slim Fit');
    fireEvent.click(screen.getByRole('button', { name: 'حذف Slim Fit' }));
    expect(callsWith('DELETE')).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'نعم' }));
    await waitFor(() => expect(callsWith('DELETE')).toHaveLength(1));
    await waitFor(() => expect(screen.queryByText('Slim Fit')).toBeNull());
    expect(confirmSpy).not.toHaveBeenCalled();
  });

  it('cancels deletion', async () => {
    render(<StoreItemsPage />);
    await screen.findByText('Slim Fit');
    fireEvent.click(screen.getByRole('button', { name: 'حذف Slim Fit' }));
    fireEvent.click(screen.getByRole('button', { name: 'إلغاء' }));
    expect(callsWith('DELETE')).toHaveLength(0);
    expect(screen.getByRole('button', { name: 'حذف Slim Fit' })).toBeTruthy();
  });

  it('uploads the chosen picture and sends the returned url as imageUrl', async () => {
    render(<StoreItemsPage />);
    await screen.findByText('Slim Fit');

    fireEvent.change(screen.getByLabelText('رمز الأدمن'), { target: { value: 'tok' } });
    fireEvent.change(screen.getByLabelText('الشعار'), { target: { value: 'Loose Fit' } });
    fireEvent.change(screen.getByLabelText('السعر'), { target: { value: '$30' } });

    choosePicture();

    await waitFor(() => expect(uploadCalls()).toHaveLength(1));
    const [, uploadInit] = uploadCalls()[0];
    expect(uploadInit.headers.Authorization).toBe('Bearer tok');
    expect(uploadInit.headers['x-admin-token']).toBe('tok');
    expect(uploadInit.headers['Content-Type']).toBeUndefined();
    expect(uploadInit.body instanceof FormData).toBe(true);
    expect(uploadInit.body.get('image').name).toBe('picture.png');

    const saveButton = screen.getByRole('button', { name: 'إضافة العنصر' });
    await waitFor(() => expect(saveButton.disabled).toBe(false));
    expect(screen.getByAltText('معاينة الصورة').getAttribute('src')).toBe(
      `${API_BASE}/images/uploaded.png`
    );

    fireEvent.click(saveButton);
    await waitFor(() => expect(storeItemWrites('POST')).toHaveLength(1));
    const payload = JSON.parse(storeItemWrites('POST')[0][1].body);
    expect(payload.imageUrl).toBe('/images/uploaded.png');
    expect(payload.image).toBeUndefined();
  });

  it('saves the uploaded picture as imageUrl and shows it in the table without a reload', async () => {
    items = [
      {
        id: 'i1',
        regularFitSlogan: 'Slim Fit',
        price: '$20',
        category: 'Men',
        image: '/images/old.png'
      }
    ];
    uploadResult = { status: 200, data: { url: '/images/new.png' } };

    render(<StoreItemsPage />);
    await screen.findByText('Slim Fit');
    fireEvent.click(screen.getByRole('button', { name: 'تعديل Slim Fit' }));

    choosePicture('new.png');
    await waitFor(() => expect(uploadCalls()).toHaveLength(1));
    await waitFor(() =>
      expect(screen.getByAltText('معاينة الصورة').getAttribute('src')).toBe(
        `${API_BASE}/images/new.png`
      )
    );

    const saveButton = screen.getByRole('button', { name: 'حفظ التعديل' });
    await waitFor(() => expect(saveButton.disabled).toBe(false));
    fireEvent.click(saveButton);

    await waitFor(() => expect(storeItemWrites('PUT')).toHaveLength(1));
    const payload = JSON.parse(storeItemWrites('PUT')[0][1].body);
    expect(payload.imageUrl).toBe('/images/new.png');
    expect(payload.regularFitSlogan).toBe('Slim Fit');
    expect(payload.price).toBe('$20');
    expect(payload.category).toBe('Men');

    await waitFor(() =>
      expect(screen.getByAltText('Slim Fit').getAttribute('src')).toBe(
        `${API_BASE}/images/new.png`
      )
    );
    expect(items[0].imageUrl).toBe('/images/new.png');
  });

  it('disables the save button while the upload is in flight and re-enables it in finally', async () => {
    let resolveUpload;
    uploadHandler = () =>
      new Promise((resolve) => {
        resolveUpload = resolve;
      });

    render(<StoreItemsPage />);
    await screen.findByText('Slim Fit');
    fireEvent.change(screen.getByLabelText('الشعار'), { target: { value: 'Loose Fit' } });
    fireEvent.change(screen.getByLabelText('السعر'), { target: { value: '$30' } });

    choosePicture('pending.png');

    const saveButton = screen.getByRole('button', { name: 'إضافة العنصر' });
    await waitFor(() => expect(saveButton.disabled).toBe(true));
    await waitFor(() => expect(typeof resolveUpload).toBe('function'));
    expect(storeItemWrites('POST')).toHaveLength(0);

    resolveUpload(jsonResponse(200, { url: '/images/pending.png' }));

    await waitFor(() => expect(saveButton.disabled).toBe(false));
    fireEvent.click(saveButton);
    await waitFor(() => expect(storeItemWrites('POST')).toHaveLength(1));
    const payload = JSON.parse(storeItemWrites('POST')[0][1].body);
    expect(payload.imageUrl).toBe('/images/pending.png');
  });

  it('keeps the previous imageUrl and shows an inline error when the upload fails', async () => {
    items = [
      {
        id: 'i1',
        regularFitSlogan: 'Slim Fit',
        price: '$20',
        category: 'Men',
        image: '/images/old.png'
      }
    ];
    uploadResult = { status: 400, data: { error: 'Only image files are allowed' } };

    render(<StoreItemsPage />);
    await screen.findByText('Slim Fit');
    fireEvent.click(screen.getByRole('button', { name: 'تعديل Slim Fit' }));
    expect(screen.getByLabelText('رابط الصورة').value).toBe('/images/old.png');

    choosePicture('notes.txt', 'text/plain');

    expect(await screen.findByText(/تعذر رفع الصورة/)).toBeTruthy();
    expect(screen.getByLabelText('رابط الصورة').value).toBe('/images/old.png');
    expect(screen.getByAltText('معاينة الصورة').getAttribute('src')).toBe(
      `${API_BASE}/images/old.png`
    );
    expect(storeItemWrites('POST')).toHaveLength(0);
  });

  it('resolves root-relative image urls in the table and the preview', async () => {
    items = [
      {
        id: 'i1',
        regularFitSlogan: 'Slim Fit',
        price: '$20',
        category: 'Men',
        image: '/images/slim.png'
      }
    ];

    render(<StoreItemsPage />);
    const rowImage = await screen.findByAltText('Slim Fit');
    expect(rowImage.getAttribute('src')).toBe(`${API_BASE}/images/slim.png`);

    fireEvent.click(screen.getByRole('button', { name: 'تعديل Slim Fit' }));
    expect(screen.getByAltText('معاينة الصورة').getAttribute('src')).toBe(
      `${API_BASE}/images/slim.png`
    );
  });

  it('keeps absolute image urls unchanged in the table and the preview', async () => {
    const absolute = 'https://cdn.example.com/images/slim.png';
    items = [
      {
        id: 'i1',
        regularFitSlogan: 'Slim Fit',
        price: '$20',
        category: 'Men',
        image: absolute
      }
    ];

    render(<StoreItemsPage />);
    const rowImage = await screen.findByAltText('Slim Fit');
    expect(rowImage.getAttribute('src')).toBe(absolute);

    fireEvent.click(screen.getByRole('button', { name: 'تعديل Slim Fit' }));
    expect(screen.getByAltText('معاينة الصورة').getAttribute('src')).toBe(absolute);
  });

  it('does not duplicate slashes for an already joined image url', async () => {
    const joined = `${API_BASE}/images/slim.png`;
    items = [
      {
        id: 'i1',
        regularFitSlogan: 'Slim Fit',
        price: '$20',
        category: 'Men',
        image: joined
      }
    ];

    render(<StoreItemsPage />);
    const rowImage = await screen.findByAltText('Slim Fit');
    expect(rowImage.getAttribute('src')).toBe(joined);
    expect(rowImage.getAttribute('src')).toBe(`${API_BASE}/images/slim.png`);
  });

  it('shows the localized 413 error instead of a generic failure', async () => {
    uploadResult = {
      status: 413,
      data: {
        error: 'FILE_TOO_LARGE',
        code: 'FILE_TOO_LARGE',
        message: 'Image exceeds the maximum size of 10 MB',
        messageAr: 'حجم الصورة يتجاوز الحد الأقصى المسموح به وهو 10 MB'
      }
    };

    render(<StoreItemsPage />);
    await screen.findByText('Slim Fit');
    choosePicture('big.png');

    expect(await screen.findByText(/الحد الأقصى/)).toBeTruthy();
    expect(uploadCalls()).toHaveLength(1);
  });

  it('falls back to the localized 413 message when the response has no body', async () => {
    uploadResult = { status: 413, data: {} };

    render(<StoreItemsPage />);
    await screen.findByText('Slim Fit');
    choosePicture('big.png');

    expect(await screen.findByText(/الحد الأقصى/)).toBeTruthy();
  });

  it('compresses the picture before the FormData request is sent', async () => {
    const stub = stubLargeImage();
    try {
      render(<StoreItemsPage />);
      await screen.findByText('Slim Fit');
      fireEvent.change(screen.getByLabelText('الشعار'), { target: { value: 'Loose Fit' } });
      fireEvent.change(screen.getByLabelText('السعر'), { target: { value: '$30' } });

      choosePicture('big.png', 'image/png');

      await waitFor(() => expect(uploadCalls()).toHaveLength(1));
      const uploaded = uploadCalls()[0][1].body.get('image');
      expect(uploaded.name).toBe('big.jpg');
      expect(uploaded.type).toBe('image/jpeg');

      await waitFor(() =>
        expect(screen.getByAltText('معاينة الصورة').getAttribute('src')).toBe(
          `${API_BASE}/images/uploaded.png`
        )
      );
    } finally {
      stub.restore();
    }
  });
});

describe('compressImageFile', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('shrinks pictures longer than 1600 px to exactly 1600 px and exports jpeg', async () => {
    const stub = stubLargeImage({ width: 3200, height: 1600 });
    try {
      const file = new File([new Uint8Array([1, 2, 3])], 'big.png', { type: 'image/png' });
      const result = await compressImageFile(file);

      expect(result).not.toBe(file);
      expect(result.name).toBe('big.jpg');
      expect(result.type).toBe('image/jpeg');
      expect(stub.canvas().width).toBe(1600);
      expect(stub.canvas().height).toBe(800);
      expect(stub.drawImage).toHaveBeenCalled();
      expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:mock-image');
    } finally {
      stub.restore();
    }
  });

  it('keeps pictures at or below 1600 px unchanged with their name and mime type', async () => {
    const stub = stubLargeImage({ width: 1200, height: 800 });
    try {
      const file = new File(['small'], 'small.png', { type: 'image/png' });
      await expect(compressImageFile(file)).resolves.toBe(file);
    } finally {
      stub.restore();
    }
  });

  it('returns the original picture when compression is not available', async () => {
    const file = new File([new Uint8Array([1])], 'plain.png', { type: 'image/png' });
    await expect(compressImageFile(file)).resolves.toBe(file);
  });
});
