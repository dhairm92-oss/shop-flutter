import crypto from 'crypto';
import express, { Express } from 'express';
import fs from 'fs';
import os from 'os';
import path from 'path';
import request from 'supertest';
import { PrismaClient } from '@prisma/client';
import { StorefrontRepository } from './storefront.repository';
import { isAdminAllowed, isLocalAddress } from './storefront.service';
import { createStorefrontRouter } from './storefront.router';

const ADMIN_HEADER = 'x-admin-token';
const DEVICE_HEADER = 'x-device-id';
const TEMPLATE_DB = path.resolve(__dirname, '../../../prisma/test.db');
const IMAGE_A = '/images/test-image-a.png';
const IMAGE_B = '/images/test-image-b.png';

describe('storefront endpoints', () => {
  let dir: string;
  let client: PrismaClient;
  let app: Express;
  let adminKey: string;
  let previousKey: string | undefined;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'storefront-test-'));
    const file = path.join(dir, 'store.db');
    fs.copyFileSync(TEMPLATE_DB, file);
    client = new PrismaClient({ datasources: { db: { url: `file:${file.replace(/\\/g, '/')}` } } });
    app = express();
    app.use(express.json());
    app.use('/api', createStorefrontRouter(new StorefrontRepository(client)));
    previousKey = process.env.ADMIN_TOKEN;
    adminKey = crypto.randomBytes(12).toString('hex');
    process.env.ADMIN_TOKEN = adminKey;
  });

  afterEach(async () => {
    if (previousKey === undefined) delete process.env.ADMIN_TOKEN;
    else process.env.ADMIN_TOKEN = previousKey;
    await client.$disconnect();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  async function addItem(slogan = 'Regular Fit Test', category = 'Tshirts', price = '$ 100'): Promise<string> {
    const res = await request(app)
      .post('/api/admin/store/items')
      .set(ADMIN_HEADER, adminKey)
      .send({ regularFitSlogan: slogan, price, image: IMAGE_A, category });
    expect(res.status).toBe(201);
    return res.body.data.id as string;
  }

  describe('public endpoints', () => {
    it('lists an empty storefront before anything is created', async () => {
      const items = await request(app).get('/api/store/items');
      expect(items.status).toBe(200);
      expect(items.body.data).toEqual([]);
      const categories = await request(app).get('/api/store/categories');
      expect(categories.body.data).toEqual([]);
    });

    it('serves items with the mobile field names and types', async () => {
      const id = await addItem('Regular Fit Black', 'Tshirts', '$ 1,690');
      const res = await request(app).get('/api/store/items');
      expect(res.status).toBe(200);
      expect(res.body.data).toEqual([
        {
          id,
          regularFitSlogan: 'Regular Fit Black',
          price: '$ 1,690',
          image: IMAGE_A,
          imageUrl: IMAGE_A,
          category: 'Tshirts',
          createdAt: expect.any(String)
        }
      ]);
    });

    it('filters by q and category', async () => {
      await addItem('Regular Fit Polo', 'Tshirts');
      await addItem('Slim Jeans', 'Jeans');
      const q = await request(app).get('/api/store/items').query({ q: 'polo' });
      expect(q.body.data).toHaveLength(1);
      const jeans = await request(app).get('/api/store/items').query({ category: 'Jeans' });
      expect(jeans.body.data).toHaveLength(1);
      const none = await request(app).get('/api/store/items').query({ category: 'Hoodie' });
      expect(none.body.data).toHaveLength(0);
    });

    it('returns one item or 404', async () => {
      const id = await addItem();
      const ok = await request(app).get(`/api/store/items/${id}`);
      expect(ok.status).toBe(200);
      expect(ok.body.data.id).toBe(id);
      const missing = await request(app).get('/api/store/items/unknown');
      expect(missing.status).toBe(404);
      expect(typeof missing.body.error).toBe('string');
    });

    it('lists categories created by items', async () => {
      await addItem('A', 'Tshirts');
      await addItem('B', 'Jeans');
      const res = await request(app).get('/api/store/categories');
      expect(res.body.data.map((c: { name: string }) => c.name)).toEqual(['Tshirts', 'Jeans']);
    });

    it('shows a product inserted directly in the Product table', async () => {
      const category = await client.category.create({
        data: { nameAr: 'أحذية', nameEn: 'Shoes', slug: 'shoes', createdAt: new Date() }
      });
      const product = await client.product.create({
        data: {
          categoryId: category.id,
          titleAr: 'حذاء',
          titleEn: 'Catalog Sneaker',
          descriptionAr: 'وصف',
          descriptionEn: 'Description',
          price: 300,
          stock: 2,
          images: JSON.stringify([IMAGE_B]),
          createdAt: new Date()
        }
      });
      const res = await request(app).get(`/api/store/items/${product.id}`);
      expect(res.status).toBe(200);
      expect(res.body.data.regularFitSlogan).toBe('Catalog Sneaker');
      expect(res.body.data.price).toBe('$ 300');
      expect(res.body.data.category).toBe('Shoes');
      expect(res.body.data.imageUrl).toBe(IMAGE_B);
    });
  });

  describe('device favourites', () => {
    it('answers 400 without x-device-id', async () => {
      const list = await request(app).get('/api/store/favorites');
      expect(list.status).toBe(400);
      const toggle = await request(app).post('/api/store/favorites/toggle').send({ itemId: await addItem() });
      expect(toggle.status).toBe(400);
    });

    it('toggles on and off and isolates devices', async () => {
      const itemId = await addItem();
      const on = await request(app).post('/api/store/favorites/toggle').set(DEVICE_HEADER, 'dev-a').send({ itemId });
      expect(on.body.data).toEqual({ favorited: true, itemId });

      const mine = await request(app).get('/api/store/favorites').set(DEVICE_HEADER, 'dev-a');
      expect(mine.body.data).toHaveLength(1);
      expect(mine.body.data[0].id).toBe(itemId);
      const other = await request(app).get('/api/store/favorites').set(DEVICE_HEADER, 'dev-b');
      expect(other.body.data).toHaveLength(0);

      const off = await request(app).post('/api/store/favorites/toggle').set(DEVICE_HEADER, 'dev-a').send({ itemId });
      expect(off.body.data.favorited).toBe(false);
      const after = await request(app).get('/api/store/favorites').set(DEVICE_HEADER, 'dev-a');
      expect(after.body.data).toHaveLength(0);
    });

    it('rejects unknown items and missing itemId', async () => {
      const unknown = await request(app)
        .post('/api/store/favorites/toggle')
        .set(DEVICE_HEADER, 'dev-a')
        .send({ itemId: 'nope' });
      expect(unknown.status).toBe(404);
      const empty = await request(app).post('/api/store/favorites/toggle').set(DEVICE_HEADER, 'dev-a').send({});
      expect(empty.status).toBe(400);
    });
  });

  describe('item reviews', () => {
    const reviewsUrl = (id: string): string => `/api/store/items/${id}/reviews`;

    it('returns an empty summary for an item without reviews', async () => {
      const id = await addItem();
      const res = await request(app).get(reviewsUrl(id));
      expect(res.status).toBe(200);
      expect(res.body.data).toEqual({
        reviews: [],
        count: 0,
        average: 0,
        breakdown: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 }
      });
    });

    it('creates a review with 201 using the device header and stores it in Prisma', async () => {
      const id = await addItem();
      const created = await request(app)
        .post(reviewsUrl(id))
        .set(DEVICE_HEADER, 'dev-a')
        .send({ rating: 5, comment: 'Lovely fabric' });
      expect(created.status).toBe(201);
      expect(created.body.data.itemId).toBe(id);
      expect(created.body.data.deviceId).toBe('dev-a');
      expect(created.body.data.rating).toBe(5);
      expect(created.body.data.comment).toBe('Lovely fabric');
      expect(typeof created.body.data.createdAt).toBe('string');

      const rows = await client.storeReview.findMany();
      expect(rows.map(row => row.id)).toEqual([created.body.data.id]);
    });

    it('summarises count, average and breakdown, newest first', async () => {
      const id = await addItem();
      for (const rating of [5, 4, 4, 1]) {
        const res = await request(app)
          .post(reviewsUrl(id))
          .set(DEVICE_HEADER, 'dev-a')
          .send({ rating, comment: `rated ${rating}` });
        expect(res.status).toBe(201);
      }
      const res = await request(app).get(reviewsUrl(id));
      expect(res.status).toBe(200);
      expect(res.body.data.count).toBe(4);
      expect(res.body.data.average).toBe(3.5);
      expect(res.body.data.breakdown).toEqual({ '5': 1, '4': 2, '3': 0, '2': 0, '1': 1 });
      expect(res.body.data.reviews).toHaveLength(4);
      expect(res.body.data.reviews[0].comment).toBe('rated 1');
    });

    it('answers 404 for an unknown item', async () => {
      const list = await request(app).get(reviewsUrl('unknown'));
      expect(list.status).toBe(404);
      expect(typeof list.body.error).toBe('string');
      const add = await request(app)
        .post(reviewsUrl('unknown'))
        .set(DEVICE_HEADER, 'dev-a')
        .send({ rating: 4, comment: 'hi' });
      expect(add.status).toBe(404);
    });

    it('answers 400 with a message for invalid input', async () => {
      const id = await addItem();
      const send = (payload: Record<string, unknown>, device: string | undefined) => {
        const call = request(app).post(reviewsUrl(id));
        if (device !== undefined) call.set(DEVICE_HEADER, device);
        return call.send(payload);
      };
      const invalid: Array<[Record<string, unknown>, string | undefined]> = [
        [{ rating: 0, comment: 'x' }, 'dev-a'],
        [{ rating: 6, comment: 'x' }, 'dev-a'],
        [{ rating: 2.5, comment: 'x' }, 'dev-a'],
        [{ rating: '4', comment: 'x' }, 'dev-a'],
        [{ comment: 'x' }, 'dev-a'],
        [{ rating: 4, comment: '   ' }, 'dev-a'],
        [{ rating: 4 }, 'dev-a'],
        [{ rating: 4, comment: 'a'.repeat(501) }, 'dev-a'],
        [{ rating: 4, comment: 'x' }, undefined]
      ];
      for (const [payload, device] of invalid) {
        const res = await send(payload, device);
        expect(res.status).toBe(400);
        expect(typeof res.body.error).toBe('string');
        expect(res.body.error.length).toBeGreaterThan(0);
      }
      const after = await request(app).get(reviewsUrl(id));
      expect(after.body.data.count).toBe(0);
    });

    it('accepts a comment of exactly 500 characters', async () => {
      const id = await addItem();
      const res = await request(app)
        .post(reviewsUrl(id))
        .set(DEVICE_HEADER, 'dev-a')
        .send({ rating: 3, comment: 'a'.repeat(500) });
      expect(res.status).toBe(201);
    });

    it('removes reviews when the item is deleted', async () => {
      const id = await addItem();
      await request(app).post(reviewsUrl(id)).set(DEVICE_HEADER, 'dev-a').send({ rating: 5, comment: 'bye' });
      const removed = await request(app).delete(`/api/admin/store/items/${id}`).set(ADMIN_HEADER, adminKey);
      expect(removed.status).toBe(200);
      expect(await client.storeReview.count()).toBe(0);
    });
  });

  describe('admin endpoints', () => {
    const newItem = {
      regularFitSlogan: 'Regular Fit Hoodie',
      price: '$ 900',
      image: IMAGE_B,
      category: 'Hoodie'
    };

    it('answers 401 without a matching token', async () => {
      const id = await addItem();
      const calls = [
        request(app).post('/api/admin/store/items').send(newItem),
        request(app).put(`/api/admin/store/items/${id}`).send(newItem),
        request(app).delete(`/api/admin/store/items/${id}`),
        request(app).post('/api/admin/store/categories').send({ name: 'Caps' }),
        request(app).put('/api/admin/store/categories/x').send({ name: 'Caps' }),
        request(app).delete('/api/admin/store/categories/x'),
        request(app).get('/api/admin/store/favorites'),
        request(app).post('/api/admin/store/items').set(ADMIN_HEADER, 'wrong').send(newItem)
      ];
      for (const res of await Promise.all(calls)) {
        expect(res.status).toBe(401);
      }
    });

    it('creates, updates and deletes items', async () => {
      const created = await request(app).post('/api/admin/store/items').set(ADMIN_HEADER, adminKey).send(newItem);
      expect(created.status).toBe(201);
      expect(created.body.data.imageUrl).toBe(newItem.image);
      const id = created.body.data.id as string;

      const updated = await request(app)
        .put(`/api/admin/store/items/${id}`)
        .set(ADMIN_HEADER, adminKey)
        .send({ price: '$ 800' });
      expect(updated.status).toBe(200);
      expect(updated.body.data.price).toBe('$ 800');
      expect(updated.body.data.regularFitSlogan).toBe('Regular Fit Hoodie');
      expect(updated.body.data.imageUrl).toBe(newItem.image);

      const removed = await request(app).delete(`/api/admin/store/items/${id}`).set(ADMIN_HEADER, adminKey);
      expect(removed.status).toBe(200);
      const gone = await request(app).get(`/api/store/items/${id}`);
      expect(gone.status).toBe(404);
    });

    it('persists a new imageUrl after an admin save and serves it on later reads', async () => {
      const created = await request(app).post('/api/admin/store/items').set(ADMIN_HEADER, adminKey).send(newItem);
      const id = created.body.data.id as string;

      const saved = await request(app)
        .put(`/api/admin/store/items/${id}`)
        .set(ADMIN_HEADER, adminKey)
        .send({
          regularFitSlogan: 'Regular Fit Hoodie Updated',
          price: '$ 850',
          category: 'Hoodie',
          imageUrl: IMAGE_A
        });
      expect(saved.status).toBe(200);
      expect(saved.body.data.imageUrl).toBe(IMAGE_A);
      expect(saved.body.data.image).toBe(IMAGE_A);

      const fetched = await request(app).get(`/api/store/items/${id}`);
      expect(fetched.status).toBe(200);
      expect(fetched.body.data.imageUrl).toBe(IMAGE_A);
      expect(fetched.body.data.regularFitSlogan).toBe('Regular Fit Hoodie Updated');
      expect(fetched.body.data.price).toBe('$ 850');
      expect(fetched.body.data.category).toBe('Hoodie');

      const product = await client.product.findUnique({ where: { id } });
      expect(product?.titleEn).toBe('Regular Fit Hoodie Updated');
    });

    it('validates item input and unknown ids', async () => {
      const invalid = await request(app)
        .post('/api/admin/store/items')
        .set(ADMIN_HEADER, adminKey)
        .send({ price: '$ 1' });
      expect(invalid.status).toBe(400);
      const badPrice = await request(app)
        .post('/api/admin/store/items')
        .set(ADMIN_HEADER, adminKey)
        .send({ ...newItem, price: 'free' });
      expect(badPrice.status).toBe(400);
      const id = await addItem();
      const badUpdate = await request(app)
        .put(`/api/admin/store/items/${id}`)
        .set(ADMIN_HEADER, adminKey)
        .send({ price: '' });
      expect(badUpdate.status).toBe(400);
      const missing = await request(app)
        .put('/api/admin/store/items/nope')
        .set(ADMIN_HEADER, adminKey)
        .send({ price: '$ 1' });
      expect(missing.status).toBe(404);
      const missingDelete = await request(app).delete('/api/admin/store/items/nope').set(ADMIN_HEADER, adminKey);
      expect(missingDelete.status).toBe(404);
    });

    it('removes favourites when an item is deleted and lists them for admins', async () => {
      const itemId = await addItem();
      await request(app).post('/api/store/favorites/toggle').set(DEVICE_HEADER, 'dev-a').send({ itemId });
      const before = await request(app).get('/api/admin/store/favorites').set(ADMIN_HEADER, adminKey);
      expect(before.body.data).toHaveLength(1);

      await request(app).delete(`/api/admin/store/items/${itemId}`).set(ADMIN_HEADER, adminKey);
      const after = await request(app).get('/api/admin/store/favorites').set(ADMIN_HEADER, adminKey);
      expect(after.body.data).toHaveLength(0);
    });

    it('creates, updates and deletes categories', async () => {
      const created = await request(app)
        .post('/api/admin/store/categories')
        .set(ADMIN_HEADER, adminKey)
        .send({ name: 'Caps' });
      expect(created.status).toBe(201);
      const id = created.body.data.id as string;

      const updated = await request(app)
        .put(`/api/admin/store/categories/${id}`)
        .set(ADMIN_HEADER, adminKey)
        .send({ name: 'Hats' });
      expect(updated.body.data.name).toBe('Hats');

      const bad = await request(app)
        .put(`/api/admin/store/categories/${id}`)
        .set(ADMIN_HEADER, adminKey)
        .send({});
      expect(bad.status).toBe(400);

      const removed = await request(app).delete(`/api/admin/store/categories/${id}`).set(ADMIN_HEADER, adminKey);
      expect(removed.status).toBe(200);
      const missing = await request(app).delete(`/api/admin/store/categories/${id}`).set(ADMIN_HEADER, adminKey);
      expect(missing.status).toBe(404);
    });

    it('answers 409 when deleting a category that still has items', async () => {
      await addItem('Held', 'Tshirts');
      const categories = await request(app).get('/api/store/categories');
      const id = categories.body.data[0].id as string;
      const res = await request(app).delete(`/api/admin/store/categories/${id}`).set(ADMIN_HEADER, adminKey);
      expect(res.status).toBe(409);
    });

    it('lets a local caller through when ADMIN_TOKEN is unset', async () => {
      delete process.env.ADMIN_TOKEN;
      const res = await request(app).post('/api/admin/store/categories').send({ name: 'Caps' });
      expect(res.status).toBe(201);
    });
  });

  describe('item sizes', () => {
    it('gives a new item exactly the sizes S, M and L in order', async () => {
      const id = await addItem();
      const res = await request(app).get(`/api/store/items/${id}/sizes`);
      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        sizes: [
          { id: expect.any(String), itemId: id, title: 'S', sortOrder: 0 },
          { id: expect.any(String), itemId: id, title: 'M', sortOrder: 1 },
          { id: expect.any(String), itemId: id, title: 'L', sortOrder: 2 }
        ]
      });
    });

    it('seeds S, M and L for items that were stored before sizes existed', async () => {
      const category = await client.category.create({
        data: { id: 'cat-old', nameAr: 'Old', nameEn: 'Old', slug: 'old', createdAt: new Date() }
      });
      await client.product.create({
        data: {
          id: 'old-item',
          categoryId: category.id,
          titleAr: 'Old',
          titleEn: 'Old',
          descriptionAr: '',
          descriptionEn: '',
          price: 10,
          images: JSON.stringify([IMAGE_A]),
          createdAt: new Date()
        }
      });
      const res = await request(app).get('/api/store/items/old-item/sizes');
      expect(res.status).toBe(200);
      expect(res.body.sizes.map((size: { title: string }) => size.title)).toEqual(['S', 'M', 'L']);
      await request(app).get('/api/store/items/old-item/sizes');
      expect(await client.storeItemSize.count({ where: { itemId: 'old-item' } })).toBe(3);
    });

    it('answers 404 NOT_FOUND for an unknown item', async () => {
      const res = await request(app).get('/api/store/items/missing/sizes');
      expect(res.status).toBe(404);
      expect(res.body).toEqual({ error: 'NOT_FOUND', message: expect.any(String) });
    });

    it('lets an admin create, update and delete sizes', async () => {
      const id = await addItem();
      const created = await request(app)
        .post(`/api/admin/store/items/${id}/sizes`)
        .set(ADMIN_HEADER, adminKey)
        .send({ title: ' XL ' });
      expect(created.status).toBe(201);
      expect(created.body.size).toEqual({ id: expect.any(String), itemId: id, title: 'XL', sortOrder: 3 });
      const sizeId = created.body.size.id as string;

      const updated = await request(app)
        .put(`/api/admin/store/sizes/${sizeId}`)
        .set(ADMIN_HEADER, adminKey)
        .send({ title: 'XS', sortOrder: 0 });
      expect(updated.status).toBe(200);
      expect(updated.body.size).toMatchObject({ id: sizeId, title: 'XS', sortOrder: 0 });

      const all = await request(app).get('/api/admin/store/sizes').set(ADMIN_HEADER, adminKey);
      expect(all.status).toBe(200);
      expect(all.body.sizes).toHaveLength(4);
      expect(all.body.sizes[0]).toMatchObject({ itemId: id, itemTitle: 'Regular Fit Test' });

      const removed = await request(app).delete(`/api/admin/store/sizes/${sizeId}`).set(ADMIN_HEADER, adminKey);
      expect(removed.status).toBe(200);
      expect(removed.body.size.id).toBe(sizeId);
      const left = await request(app).get(`/api/store/items/${id}/sizes`);
      expect(left.body.sizes.map((size: { title: string }) => size.title)).toEqual(['S', 'M', 'L']);
    });

    it('answers 400 VALIDATION for an empty title', async () => {
      const id = await addItem();
      const sizeId = (await request(app).get(`/api/store/items/${id}/sizes`)).body.sizes[0].id as string;
      const calls = [
        request(app).post(`/api/admin/store/items/${id}/sizes`).set(ADMIN_HEADER, adminKey).send({ title: '' }),
        request(app).post(`/api/admin/store/items/${id}/sizes`).set(ADMIN_HEADER, adminKey).send({ title: '   ' }),
        request(app).post(`/api/admin/store/items/${id}/sizes`).set(ADMIN_HEADER, adminKey).send({}),
        request(app).put(`/api/admin/store/sizes/${sizeId}`).set(ADMIN_HEADER, adminKey).send({ title: '' })
      ];
      for (const res of await Promise.all(calls)) {
        expect(res.status).toBe(400);
        expect(res.body).toEqual({ error: 'VALIDATION', message: expect.any(String) });
      }
    });

    it('answers 404 for unknown sizes and 409 for a duplicate title', async () => {
      const id = await addItem();
      const update = await request(app).put('/api/admin/store/sizes/nope').set(ADMIN_HEADER, adminKey).send({ title: 'S' });
      expect(update.status).toBe(404);
      expect(update.body.error).toBe('NOT_FOUND');
      const remove = await request(app).delete('/api/admin/store/sizes/nope').set(ADMIN_HEADER, adminKey);
      expect(remove.status).toBe(404);
      const create = await request(app).post('/api/admin/store/items/nope/sizes').set(ADMIN_HEADER, adminKey).send({ title: 'S' });
      expect(create.status).toBe(404);
      const duplicate = await request(app).post(`/api/admin/store/items/${id}/sizes`).set(ADMIN_HEADER, adminKey).send({ title: 'M' });
      expect(duplicate.status).toBe(409);
      expect(duplicate.body.error).toBe('CONFLICT');
    });

    it('refuses size changes without a valid admin token', async () => {
      const id = await addItem();
      const sizeId = (await request(app).get(`/api/store/items/${id}/sizes`)).body.sizes[0].id as string;
      const calls = [
        request(app).get('/api/admin/store/sizes'),
        request(app).post(`/api/admin/store/items/${id}/sizes`).send({ title: 'XL' }),
        request(app).put(`/api/admin/store/sizes/${sizeId}`).send({ title: 'XL' }),
        request(app).delete(`/api/admin/store/sizes/${sizeId}`),
        request(app).post(`/api/admin/store/items/${id}/sizes`).set(ADMIN_HEADER, 'wrong').send({ title: 'XL' })
      ];
      for (const res of await Promise.all(calls)) {
        expect([401, 403]).toContain(res.status);
      }
      expect(await client.storeItemSize.count({ where: { itemId: id } })).toBe(3);
    });

    it('refuses a non-local caller when ADMIN_TOKEN is not set', async () => {
      const id = await addItem();
      delete process.env.ADMIN_TOKEN;
      const remote = express();
      remote.set('trust proxy', true);
      remote.use(express.json());
      remote.use('/api', createStorefrontRouter(new StorefrontRepository(client)));
      const res = await request(remote)
        .post(`/api/admin/store/items/${id}/sizes`)
        .set('x-forwarded-for', '203.0.113.9')
        .send({ title: 'XL' });
      expect([401, 403]).toContain(res.status);
    });

    it('removes the sizes together with their item', async () => {
      const id = await addItem();
      await request(app).delete(`/api/admin/store/items/${id}`).set(ADMIN_HEADER, adminKey);
      expect(await client.storeItemSize.count()).toBe(0);
    });
  });
});

describe('isLocalAddress', () => {
  it.each(['127.0.0.1', '::1', '::ffff:127.0.0.1'])('accepts %s', ip => {
    expect(isLocalAddress(ip)).toBe(true);
  });

  it('rejects a remote address and empty values', () => {
    expect(isLocalAddress('203.0.113.5')).toBe(false);
    expect(isLocalAddress('::ffff:203.0.113.5')).toBe(false);
    expect(isLocalAddress(undefined)).toBe(false);
  });
});

describe('isAdminAllowed', () => {
  it('refuses a remote caller when no ADMIN_TOKEN is configured', () => {
    expect(isAdminAllowed(undefined, undefined, '203.0.113.5')).toBe(false);
  });

  it('accepts a local caller when no ADMIN_TOKEN is configured', () => {
    expect(isAdminAllowed(undefined, undefined, '127.0.0.1')).toBe(true);
  });

  it('requires an exact match when configured', () => {
    expect(isAdminAllowed('abc', 'abc', '203.0.113.5')).toBe(true);
    expect(isAdminAllowed('abd', 'abc', '127.0.0.1')).toBe(false);
    expect(isAdminAllowed(undefined, 'abc', '127.0.0.1')).toBe(false);
  });
});
