import fs from 'fs';
import os from 'os';
import path from 'path';
import { PrismaClient } from '@prisma/client';
import { StorefrontRepository } from './storefront.repository';
import { StorefrontError, StorefrontService, isAdminAllowed, isLocalAddress } from './storefront.service';

const TEMPLATE_DB = path.resolve(__dirname, '../../../prisma/test.db');
const IMAGE_A = '/images/test-image-a.png';
const IMAGE_B = '/images/test-image-b.png';

let dir: string;
let client: PrismaClient;
let service: StorefrontService;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'storefront-service-'));
  const file = path.join(dir, 'store.db');
  fs.copyFileSync(TEMPLATE_DB, file);
  client = new PrismaClient({ datasources: { db: { url: `file:${file.replace(/\\/g, '/')}` } } });
  service = new StorefrontService(new StorefrontRepository(client));
});

afterEach(async () => {
  await client.$disconnect();
  fs.rmSync(dir, { recursive: true, force: true });
});

async function statusOf(action: () => Promise<unknown>): Promise<number | undefined> {
  try {
    await action();
  } catch (error) {
    return error instanceof StorefrontError ? error.status : undefined;
  }
  return undefined;
}

async function addItem(slogan = 'Regular Fit Test', price = '$ 100', category = 'Tshirts', image = IMAGE_A) {
  return service.createItem({ regularFitSlogan: slogan, price, image, category });
}

describe('isLocalAddress', () => {
  it.each(['127.0.0.1', '::1', '::ffff:127.0.0.1'])('accepts %s', ip => {
    expect(isLocalAddress(ip)).toBe(true);
  });

  it('rejects remote and missing addresses', () => {
    expect(isLocalAddress('203.0.113.7')).toBe(false);
    expect(isLocalAddress(undefined)).toBe(false);
  });
});

describe('isAdminAllowed', () => {
  it('requires a matching token when ADMIN_TOKEN is set', () => {
    expect(isAdminAllowed('secret', 'secret', '203.0.113.7')).toBe(true);
    expect(isAdminAllowed('wrong', 'secret', '127.0.0.1')).toBe(false);
    expect(isAdminAllowed(undefined, 'secret', '127.0.0.1')).toBe(false);
  });

  it('falls back to local callers when no token is configured', () => {
    expect(isAdminAllowed(undefined, undefined, '::1')).toBe(true);
    expect(isAdminAllowed(undefined, undefined, '203.0.113.7')).toBe(false);
  });
});

describe('Prisma-backed items', () => {
  it('starts empty and keeps the mobile response shape', async () => {
    expect(await service.listItems()).toEqual([]);
    expect(await service.listCategories()).toEqual([]);
    const created = await addItem('Regular Fit Black', '$ 1,690');
    expect(created).toEqual({
      id: expect.any(String),
      regularFitSlogan: 'Regular Fit Black',
      price: '$ 1,690',
      image: IMAGE_A,
      imageUrl: IMAGE_A,
      category: 'Tshirts',
      createdAt: expect.any(String)
    });
  });

  it('shows a product written straight into the Product table', async () => {
    const category = await client.category.create({
      data: { nameAr: 'أحذية', nameEn: 'Shoes', slug: 'shoes', createdAt: new Date() }
    });
    const product = await client.product.create({
      data: {
        categoryId: category.id,
        titleAr: 'حذاء',
        titleEn: 'Admin Sneaker',
        descriptionAr: 'وصف',
        descriptionEn: 'Description',
        price: 250,
        stock: 3,
        images: JSON.stringify([IMAGE_B]),
        createdAt: new Date()
      }
    });
    const item = await service.getItem(product.id);
    expect(item.regularFitSlogan).toBe('Admin Sneaker');
    expect(item.price).toBe('$ 250');
    expect(item.category).toBe('Shoes');
    expect(item.imageUrl).toBe(IMAGE_B);
    expect((await service.listItems({ category: 'shoes' })).map(entry => entry.id)).toEqual([product.id]);
  });

  it('searches by text and filters by category', async () => {
    await addItem('Regular Fit Polo', '$ 10', 'Tshirts');
    await addItem('Regular Fit V-Neck', '$ 20', 'Tshirts');
    await addItem('Slim Jeans', '$ 30', 'Jeans');
    expect(await service.listItems({ q: 'polo' })).toHaveLength(1);
    expect(await service.listItems({ category: 'Jeans' })).toHaveLength(1);
    expect(await service.listItems({ category: 'tshirts', q: 'v-neck' })).toHaveLength(1);
    expect(await service.listItems({ category: 'Hoodie' })).toHaveLength(0);
  });

  it('returns one item or 404', async () => {
    const created = await addItem();
    expect((await service.getItem(created.id)).id).toBe(created.id);
    expect(await statusOf(() => service.getItem('missing'))).toBe(404);
  });

  it('creates, updates and deletes an item', async () => {
    const created = await addItem('New', '$ 5', 'Shoes');
    expect((await service.getItem(created.id)).category).toBe('Shoes');
    const updated = await service.updateItem(created.id, { price: '$ 6' });
    expect(updated.price).toBe('$ 6');
    expect(updated.regularFitSlogan).toBe('New');
    expect(updated.imageUrl).toBe(IMAGE_A);
    await service.deleteItem(created.id);
    expect(await statusOf(() => service.getItem(created.id))).toBe(404);
    expect(await statusOf(() => service.updateItem(created.id, { price: '$ 1' }))).toBe(404);
    expect(await statusOf(() => service.deleteItem(created.id))).toBe(404);
  });

  it('accepts imageUrl as an alias and prefers it over image', async () => {
    const created = await service.createItem({
      regularFitSlogan: 'Alias',
      price: '$ 7',
      imageUrl: IMAGE_B,
      category: 'Shoes'
    });
    expect(created.image).toBe(IMAGE_B);
    const updated = await service.updateItem(created.id, { image: IMAGE_A, imageUrl: IMAGE_B });
    expect(updated.imageUrl).toBe(IMAGE_B);
    expect(updated.image).toBe(IMAGE_B);
    const stored = await service.getItem(created.id);
    expect(stored.imageUrl).toBe(IMAGE_B);
  });

  it('moves an item to another category on update', async () => {
    const created = await addItem('Mover', '$ 9', 'Tshirts');
    const updated = await service.updateItem(created.id, { category: 'Hoodie' });
    expect(updated.category).toBe('Hoodie');
    expect((await service.listCategories()).map(category => category.name).sort()).toEqual(['Hoodie', 'Tshirts']);
  });

  it('rejects invalid create and update payloads with 400', async () => {
    expect(await statusOf(() => service.createItem({ price: '$ 5' }))).toBe(400);
    expect(
      await statusOf(() => service.createItem({ regularFitSlogan: 'X', price: 'free', image: IMAGE_A, category: 'A' }))
    ).toBe(400);
    expect(
      await statusOf(() => service.createItem({ regularFitSlogan: 'X', price: 0, image: IMAGE_A, category: 'A' }))
    ).toBe(400);
    const created = await addItem();
    expect(await statusOf(() => service.updateItem(created.id, { price: '' }))).toBe(400);
    expect(await statusOf(() => service.updateItem(created.id, { price: 'abc' }))).toBe(400);
    expect(await statusOf(() => service.updateItem(created.id, { regularFitSlogan: '  ' }))).toBe(400);
    expect((await service.getItem(created.id)).price).toBe('$ 100');
  });
});

describe('categories', () => {
  it('creates, renames and deletes a category', async () => {
    const created = await service.createCategory({ name: 'Hats' });
    expect(await statusOf(() => service.createCategory({ name: 'hats' }))).toBe(409);
    expect((await service.updateCategory(created.id, { name: 'Caps' })).name).toBe('Caps');
    await service.deleteCategory(created.id);
    expect(await statusOf(() => service.deleteCategory(created.id))).toBe(404);
    expect(await statusOf(() => service.updateCategory(created.id, { name: 'X' }))).toBe(404);
    expect(await statusOf(() => service.createCategory({}))).toBe(400);
  });

  it('keeps items in sync when a category is renamed', async () => {
    await addItem('One', '$ 1', 'Tshirts');
    await addItem('Two', '$ 2', 'Tshirts');
    const [tshirts] = await service.listCategories();
    await service.updateCategory(tshirts.id, { name: 'Tees' });
    expect(await service.listItems({ category: 'Tees' })).toHaveLength(2);
    expect(await service.listItems({ category: 'Tshirts' })).toHaveLength(0);
  });

  it('refuses to delete a category that still has items', async () => {
    const item = await addItem('Held', '$ 1', 'Tshirts');
    const [category] = await service.listCategories();
    expect(await statusOf(() => service.deleteCategory(category.id))).toBe(409);
    await service.deleteItem(item.id);
    await service.deleteCategory(category.id);
    expect(await service.listCategories()).toEqual([]);
  });
});

describe('favourites', () => {
  it('toggles favourites per device', async () => {
    const first = await addItem('First');
    const second = await addItem('Second');
    expect((await service.toggleFavorite('device-a', first.id)).favorited).toBe(true);
    await service.toggleFavorite('device-b', second.id);
    expect((await service.listFavorites('device-a')).map(item => item.id)).toEqual([first.id]);
    expect(await service.listAllFavorites()).toHaveLength(2);
    expect((await service.toggleFavorite('device-a', first.id)).favorited).toBe(false);
    expect(await service.listFavorites('device-a')).toEqual([]);
  });

  it('answers 400 without a device id and 404 for an unknown item', async () => {
    const first = await addItem();
    expect(await statusOf(() => service.listFavorites(undefined))).toBe(400);
    expect(await statusOf(() => service.toggleFavorite('', first.id))).toBe(400);
    expect(await statusOf(() => service.toggleFavorite('device-a', 'missing'))).toBe(404);
  });

  it('removes favourites when their item is deleted', async () => {
    const first = await addItem();
    await service.toggleFavorite('device-a', first.id);
    await service.deleteItem(first.id);
    expect(await service.listAllFavorites()).toEqual([]);
  });
});

describe('reviews', () => {
  it('returns an empty summary for an item without reviews', async () => {
    const item = await addItem();
    const summary = await service.listReviews(item.id);
    expect(summary.reviews).toEqual([]);
    expect(summary.count).toBe(0);
    expect(summary.average).toBe(0);
    expect(summary.breakdown).toEqual({ 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 });
  });

  it('stores a review with the device as author and reads it back through a new service', async () => {
    const item = await addItem();
    const review = await service.addReview(item.id, { rating: 5, comment: '  Great  ' }, 'device-a');
    expect(review.itemId).toBe(item.id);
    expect(review.deviceId).toBe('device-a');
    expect(review.authorName).toBe('device-a');
    expect(review.comment).toBe('Great');
    const reloaded = new StorefrontService(new StorefrontRepository(client));
    expect((await reloaded.listReviews(item.id)).reviews.map(entry => entry.id)).toEqual([review.id]);
  });

  it('computes count, rounded average and breakdown', async () => {
    const item = await addItem();
    for (const rating of [5, 4, 4, 1]) {
      await service.addReview(item.id, { rating, comment: `rated ${rating}` }, 'device-a');
    }
    const summary = await service.listReviews(item.id);
    expect(summary.count).toBe(4);
    expect(summary.average).toBe(3.5);
    expect(summary.breakdown).toEqual({ 5: 1, 4: 2, 3: 0, 2: 0, 1: 1 });
  });

  it('rounds the average to one decimal', async () => {
    const item = await addItem();
    for (const rating of [5, 5, 4]) {
      await service.addReview(item.id, { rating, comment: 'ok' }, 'device-a');
    }
    expect((await service.listReviews(item.id)).average).toBe(4.7);
  });

  it('lists the newest review first and keeps items separate', async () => {
    const first = await addItem('First');
    const second = await addItem('Second');
    const older = await service.addReview(first.id, { rating: 3, comment: 'older' }, 'device-a');
    const newer = await service.addReview(first.id, { rating: 4, comment: 'newer' }, 'device-b');
    await service.addReview(second.id, { rating: 1, comment: 'other item' }, 'device-a');
    expect((await service.listReviews(first.id)).reviews.map(entry => entry.id)).toEqual([newer.id, older.id]);
    expect((await service.listReviews(second.id)).count).toBe(1);
  });

  it('answers 404 for an unknown item', async () => {
    expect(await statusOf(() => service.listReviews('missing'))).toBe(404);
    expect(await statusOf(() => service.addReview('missing', { rating: 4, comment: 'x' }, 'device-a'))).toBe(404);
  });

  it('answers 400 for invalid input', async () => {
    const item = await addItem();
    const attempt = (input: { rating?: unknown; comment?: unknown }, device: string | undefined) =>
      statusOf(() => service.addReview(item.id, input, device));
    expect(await attempt({ rating: 0, comment: 'x' }, 'device-a')).toBe(400);
    expect(await attempt({ rating: 6, comment: 'x' }, 'device-a')).toBe(400);
    expect(await attempt({ rating: 3.5, comment: 'x' }, 'device-a')).toBe(400);
    expect(await attempt({ rating: '4', comment: 'x' }, 'device-a')).toBe(400);
    expect(await attempt({ comment: 'x' }, 'device-a')).toBe(400);
    expect(await attempt({ rating: 4, comment: '   ' }, 'device-a')).toBe(400);
    expect(await attempt({ rating: 4 }, 'device-a')).toBe(400);
    expect(await attempt({ rating: 4, comment: 'a'.repeat(501) }, 'device-a')).toBe(400);
    expect(await attempt({ rating: 4, comment: 'x' }, undefined)).toBe(400);
    expect(await attempt({ rating: 4, comment: 'x' }, '  ')).toBe(400);
    expect((await service.listReviews(item.id)).count).toBe(0);
  });

  it('accepts a comment of exactly 500 characters', async () => {
    const item = await addItem();
    const review = await service.addReview(item.id, { rating: 2, comment: 'a'.repeat(500) }, 'device-a');
    expect(review.comment).toHaveLength(500);
  });

  it('removes reviews when their item is deleted', async () => {
    const item = await addItem();
    await service.addReview(item.id, { rating: 5, comment: 'gone soon' }, 'device-a');
    await service.deleteItem(item.id);
    expect(await statusOf(() => service.listReviews(item.id))).toBe(404);
    expect(await client.storeReview.count()).toBe(0);
  });
});

describe('item sizes', () => {
  it('seeds S, M and L when an item is created', async () => {
    const item = await addItem();
    const sizes = await service.listItemSizes(item.id);
    expect(sizes.map(size => [size.title, size.sortOrder])).toEqual([
      ['S', 0],
      ['M', 1],
      ['L', 2]
    ]);
    expect(sizes.every(size => size.itemId === item.id)).toBe(true);
  });

  it('keeps sizes ordered by sortOrder', async () => {
    const item = await addItem();
    await service.createSize(item.id, { title: 'XS', sortOrder: 0 });
    const [first] = await service.listItemSizes(item.id);
    const xl = await service.createSize(item.id, { title: 'XL' });
    expect(xl.sortOrder).toBe(3);
    const titles = (await service.listItemSizes(item.id)).map(size => size.title);
    expect(titles[titles.length - 1]).toBe('XL');
    expect(['S', 'XS']).toContain(first.title);
  });

  it('validates titles and sort orders', async () => {
    const item = await addItem();
    expect(await statusOf(() => service.createSize(item.id, { title: '' }))).toBe(400);
    expect(await statusOf(() => service.createSize(item.id, { title: '  ' }))).toBe(400);
    expect(await statusOf(() => service.createSize(item.id, {}))).toBe(400);
    expect(await statusOf(() => service.createSize(item.id, { title: 'x'.repeat(21) }))).toBe(400);
    expect(await statusOf(() => service.createSize(item.id, { title: 'XL', sortOrder: -1 }))).toBe(400);
    expect(await statusOf(() => service.createSize(item.id, { title: 'XL', sortOrder: 1.5 }))).toBe(400);
    expect(await statusOf(() => service.createSize(item.id, { title: 'M' }))).toBe(409);
    expect(await statusOf(() => service.createSize('missing', { title: 'XL' }))).toBe(404);
    expect(await statusOf(() => service.listItemSizes('missing'))).toBe(404);
  });

  it('updates and deletes a size', async () => {
    const item = await addItem();
    const [small, medium] = await service.listItemSizes(item.id);
    expect(await statusOf(() => service.updateSize(small.id, { title: medium.title }))).toBe(409);
    expect(await statusOf(() => service.updateSize(small.id, { title: '' }))).toBe(400);
    const renamed = await service.updateSize(small.id, { title: 'Small' });
    expect(renamed).toEqual({ id: small.id, itemId: item.id, title: 'Small', sortOrder: 0 });
    const removed = await service.deleteSize(small.id);
    expect(removed.id).toBe(small.id);
    expect(await statusOf(() => service.deleteSize(small.id))).toBe(404);
    expect(await statusOf(() => service.updateSize(small.id, { title: 'S' }))).toBe(404);
    expect((await service.listItemSizes(item.id)).map(size => size.title)).toEqual(['M', 'L']);
  });

  it('lists every size with its item title for the admin', async () => {
    const first = await addItem('First Item');
    await addItem('Second Item');
    const all = await service.listAllSizes();
    expect(all).toHaveLength(6);
    expect(all.filter(size => size.itemId === first.id).every(size => size.itemTitle === 'First Item')).toBe(true);
  });

  it('removes sizes when their item is deleted', async () => {
    const item = await addItem();
    await service.deleteItem(item.id);
    expect(await client.storeItemSize.count()).toBe(0);
  });
});
