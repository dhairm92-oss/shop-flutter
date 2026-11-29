import fs from 'fs';
import path from 'path';
import request from 'supertest';
import { app, IMAGES_DIRECTORY } from './app';

describe('Express App Base Suite', () => {
  it('returns health check ok', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(typeof res.body.uptime).toBe('number');
  });

  it('returns api info on /api', async () => {
    const res = await request(app).get('/api');
    expect(res.status).toBe(200);
    expect(res.body.version).toBe('1.0.0');
  });

  it('returns 404 for unknown routes', async () => {
    const res = await request(app).get('/api/unknown-endpoint');
    expect(res.status).toBe(404);
    expect(res.body.error).toBe('Route not found');
  });
});

describe('Static product pictures', () => {
  const homepageImages = fs
    .readdirSync(IMAGES_DIRECTORY)
    .filter(name => /^homepage-image-.*\.png$/.test(name));

  it('ships homepage pictures in the served images directory', () => {
    expect(homepageImages.length).toBeGreaterThan(0);
  });

  it('serves every homepage picture with an image content type', async () => {
    for (const name of homepageImages) {
      const res = await request(app).get(`/images/${name}`);
      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toMatch(/^image\//);
      expect(res.body.length).toBeGreaterThan(0);
    }
  });

  it('returns 404 for a missing image file', async () => {
    const res = await request(app).get('/images/does-not-exist.png');
    expect(res.status).toBe(404);
    expect(res.body.error).toBe('Route not found');
  });

  it('resolves the images directory inside the backend package', () => {
    expect(path.basename(IMAGES_DIRECTORY)).toBe('images');
    expect(fs.existsSync(path.join(IMAGES_DIRECTORY, homepageImages[0]))).toBe(true);
  });
});
