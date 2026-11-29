import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { Express } from 'express';
import request from 'supertest';
import { createApp } from '../../app';

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const ADMIN_TOKEN = crypto.randomBytes(32).toString('hex');
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function pngBufferOfSize(size: number): Buffer {
  const buffer = Buffer.alloc(size, 0);
  PNG_SIGNATURE.copy(buffer, 0, 0, Math.min(PNG_SIGNATURE.length, size));
  return buffer;
}

function attachImage(
  req: request.Test,
  buffer: Buffer = PNG_SIGNATURE,
  filename = 'product.png',
  contentType = 'image/png'
): request.Test {
  return req.attach('image', buffer, { filename, contentType });
}

function adminUpload(app: Express): request.Test {
  return request(app).post('/api/admin/uploads').set('x-admin-token', ADMIN_TOKEN);
}

describe('POST /api/admin/uploads', () => {
  let app: Express;
  let imagesDirectory: string;
  let previousAdminToken: string | undefined;

  beforeAll(() => {
    previousAdminToken = process.env.ADMIN_TOKEN;
    process.env.ADMIN_TOKEN = ADMIN_TOKEN;
    imagesDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'fashion-uploads-'));
    app = createApp({
      imagesDirectory,
      mailSender: { send: async () => undefined }
    });
  });

  afterAll(() => {
    if (previousAdminToken === undefined) {
      delete process.env.ADMIN_TOKEN;
    } else {
      process.env.ADMIN_TOKEN = previousAdminToken;
    }
    fs.rmSync(imagesDirectory, { recursive: true, force: true });
  });

  it('returns 401 when no admin token is supplied', async () => {
    await attachImage(request(app).post('/api/admin/uploads')).expect(401);
  });

  it('returns 401 when the admin token is wrong', async () => {
    await attachImage(
      request(app).post('/api/admin/uploads').set('x-admin-token', 'wrong-admin-token')
    ).expect(401);
  });

  it('returns 400 when no file is sent', async () => {
    const response = await adminUpload(app).field('title', 'no file here');

    expect(response.status).toBe(400);
    expect(typeof response.body.error).toBe('string');
  });

  it('returns 400 for non-image files', async () => {
    const response = await adminUpload(app).attach('image', Buffer.from('plain text content'), {
      filename: 'notes.txt',
      contentType: 'text/plain'
    });

    expect(response.status).toBe(400);
    expect(typeof response.body.error).toBe('string');
  });

  it('saves an image with the correct admin token and returns its public url', async () => {
    const response = await attachImage(adminUpload(app));

    expect(response.status).toBe(201);
    expect(response.body.url).toMatch(/^\/images\/upload-[a-z0-9-]+\.png$/i);

    const fileName = String(response.body.url).replace('/images/', '');
    expect(fs.existsSync(path.join(imagesDirectory, fileName))).toBe(true);

    await request(app).get(response.body.url).expect(200);
  });

  it('accepts an image exactly at the 10 MB limit', async () => {
    const atLimit = pngBufferOfSize(MAX_UPLOAD_BYTES);

    const response = await attachImage(adminUpload(app), atLimit, 'at-limit.png');

    expect(response.status).toBe(201);
    expect(response.body.url).toMatch(/^\/images\/upload-[a-z0-9-]+\.png$/i);

    const fileName = String(response.body.url).replace('/images/', '');
    expect(fs.existsSync(path.join(imagesDirectory, fileName))).toBe(true);
  });

  it('rejects an image larger than 10 MB with a localized 413 response', async () => {
    const oversized = pngBufferOfSize(MAX_UPLOAD_BYTES + 1);

    const response = await attachImage(adminUpload(app), oversized, 'too-large.png');

    expect(response.status).toBe(413);
    expect(response.body.error).toBe('FILE_TOO_LARGE');
    expect(response.body.code).toBe('FILE_TOO_LARGE');
    expect(typeof response.body.message).toBe('string');
    expect(response.body.message.length).toBeGreaterThan(0);
    expect(typeof response.body.messageAr).toBe('string');
    expect(response.body.messageAr).toMatch(/[\u0600-\u06FF]/);
    expect(response.body.maxSizeBytes).toBe(MAX_UPLOAD_BYTES);
    expect(response.body.url).toBeUndefined();
  });

  it('rejects a clearly oversized image with 413', async () => {
    const oversized = pngBufferOfSize(MAX_UPLOAD_BYTES + 1024 * 1024);

    const response = await attachImage(adminUpload(app), oversized, 'way-too-large.png');

    expect(response.status).toBe(413);
    expect(response.body.code).toBe('FILE_TOO_LARGE');
  });
});
