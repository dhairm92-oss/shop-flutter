import request from 'supertest';
import crypto from 'crypto';
import { createApp } from '../../app';
import { resetDb, db } from '../../core/db';
import { generateJwt } from '../../core/auth.middleware';

describe('Catalog and Product Management Suite (REQ-002)', () => {
  const app = createApp();
  let adminToken: string;
  let customerToken: string;
  let testCategory: { id: string; slug: string };

  beforeAll(async () => {
    process.env.JWT_SECRET = process.env.JWT_SECRET || crypto.randomUUID();
  });

  afterAll(async () => {
    await db.$disconnect();
  });

  beforeEach(async () => {
    resetDb();

    const adminUser = await db.user.create({
      data: {
        email: 'admin@fashion-store.com',
        passwordHash: 'hash',
        name: 'أدمن المتجر',
        role: 'ADMIN',
        createdAt: new Date(),
        updatedAt: new Date()
      }
    });
    adminToken = generateJwt({ userId: adminUser.id, email: adminUser.email, role: adminUser.role });

    const customerUser = await db.user.create({
      data: {
        email: 'customer@fashion-store.com',
        passwordHash: 'hash',
        name: 'عميل المتجر',
        role: 'CUSTOMER',
        createdAt: new Date(),
        updatedAt: new Date()
      }
    });
    customerToken = generateJwt({ userId: customerUser.id, email: customerUser.email, role: customerUser.role });

    const cat = await db.category.create({
      data: {
        nameAr: 'ملابس رجالية',
        nameEn: 'Men Wear',
        slug: 'men-wear',
        createdAt: new Date()
      }
    });
    testCategory = cat;
  });

  describe('GET /api/categories', () => {
    it('returns all categories publicly', async () => {
      const res = await request(app).get('/api/categories');
      expect(res.status).toBe(200);
      expect(res.body.categories).toBeDefined();
      expect(res.body.categories.length).toBeGreaterThanOrEqual(1);
      expect(res.body.categories[0].nameAr).toBe('ملابس رجالية');
    });
  });

  describe('POST /api/categories (Admin)', () => {
    it('allows admin to create a new category', async () => {
      const res = await request(app)
        .post('/api/categories')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          nameAr: 'ملابس نسائية',
          nameEn: 'Women Wear',
          slug: 'women-wear'
        });

      expect(res.status).toBe(201);
      expect(res.body.category.slug).toBe('women-wear');

      const catCheck = await db.category.findUnique({ where: { slug: 'women-wear' } });
      expect(catCheck).not.toBeNull();
    });

    it('forbids non-admin users from creating categories', async () => {
      const res = await request(app)
        .post('/api/categories')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({
          nameAr: 'أطفال',
          nameEn: 'Kids',
          slug: 'kids'
        });

      expect(res.status).toBe(403);
    });
  });

  describe('Category update and delete (REQ-013)', () => {
    const validBody = () => ({ nameAr: 'ملابس رجالية جديدة', nameEn: ' New Men Wear ', slug: 'New-Men-Wear' });

    const putCategory = (id: string, body: Record<string, unknown>, token: string = adminToken) =>
      request(app).put(`/api/categories/${id}`).set('Authorization', `Bearer ${token}`).send(body);

    const deleteCategory = (id: string, token: string = adminToken) =>
      request(app).delete(`/api/categories/${id}`).set('Authorization', `Bearer ${token}`);

    const addProduct = (categoryId: string) =>
      db.product.create({
        data: {
          categoryId,
          titleAr: 'قميص',
          titleEn: 'Shirt',
          descriptionAr: 'وصف',
          descriptionEn: 'Description',
          price: 100,
          stock: 5,
          images: [],
          createdAt: new Date()
        }
      });

    it('updates a category and returns it', async () => {
      const res = await putCategory(testCategory.id, validBody());
      expect(res.status).toBe(200);
      expect(res.body.category.id).toBe(testCategory.id);
      expect(res.body.category.nameAr).toBe('ملابس رجالية جديدة');
      expect(res.body.category.nameEn).toBe('New Men Wear');
      expect(res.body.category.slug).toBe('new-men-wear');

      const stored = await db.category.findUnique({ where: { id: testCategory.id } });
      expect(stored?.slug).toBe('new-men-wear');
    });

    it('allows keeping the same slug on update', async () => {
      const res = await putCategory(testCategory.id, { ...validBody(), slug: testCategory.slug });
      expect(res.status).toBe(200);
      expect(res.body.category.slug).toBe(testCategory.slug);
    });

    it('returns 404 when updating an unknown category', async () => {
      const res = await putCategory(crypto.randomUUID(), validBody());
      expect(res.status).toBe(404);
    });

    it.each(['nameAr', 'nameEn', 'slug'])('returns 400 for an empty %s on update', async (key) => {
      const res = await putCategory(testCategory.id, { ...validBody(), [key]: '   ' });
      expect(res.status).toBe(400);
      expect(res.body.fields[key]).toBeDefined();
    });

    it.each(['nameAr', 'nameEn', 'slug'])('returns 400 for a non-string %s on update', async (key) => {
      const res = await putCategory(testCategory.id, { ...validBody(), [key]: 42 });
      expect(res.status).toBe(400);
      expect(res.body.fields[key]).toBeDefined();
    });

    it('returns 400 for a missing field on update and keeps the stored category', async () => {
      const { slug: _slug, ...rest } = validBody();
      const res = await putCategory(testCategory.id, rest);
      expect(res.status).toBe(400);

      const stored = await db.category.findUnique({ where: { id: testCategory.id } });
      expect(stored?.nameEn).toBe('Men Wear');
    });

    it('returns 409 when the slug belongs to another category', async () => {
      await db.category.create({
        data: { nameAr: 'نسائي', nameEn: 'Women', slug: 'women', createdAt: new Date() }
      });
      const res = await putCategory(testCategory.id, { ...validBody(), slug: 'women' });
      expect(res.status).toBe(409);
    });

    it('rejects category update for customers and anonymous callers', async () => {
      const forbidden = await putCategory(testCategory.id, validBody(), customerToken);
      expect(forbidden.status).toBe(403);

      const anonymous = await request(app).put(`/api/categories/${testCategory.id}`).send(validBody());
      expect(anonymous.status).toBe(401);
    });

    it('deletes an empty category and removes it from the public list', async () => {
      const res = await deleteCategory(testCategory.id);
      expect(res.status).toBe(204);

      const list = await request(app).get('/api/categories');
      expect(list.status).toBe(200);
      const ids = (list.body.categories as { id: string }[]).map(c => c.id);
      expect(ids).not.toContain(testCategory.id);
    });

    it('returns 404 when deleting an unknown category', async () => {
      const res = await deleteCategory(crypto.randomUUID());
      expect(res.status).toBe(404);
    });

    it('returns 409 with a clear message when the category still has products', async () => {
      await addProduct(testCategory.id);

      const res = await deleteCategory(testCategory.id);
      expect(res.status).toBe(409);
      expect(res.body.message).toContain('products');

      const stored = await db.category.findUnique({ where: { id: testCategory.id } });
      expect(stored).not.toBeNull();
    });

    it('rejects category delete for customers and anonymous callers', async () => {
      const forbidden = await deleteCategory(testCategory.id, customerToken);
      expect(forbidden.status).toBe(403);

      const anonymous = await request(app).delete(`/api/categories/${testCategory.id}`);
      expect(anonymous.status).toBe(401);

      const stored = await db.category.findUnique({ where: { id: testCategory.id } });
      expect(stored).not.toBeNull();
    });
  });

  describe('Products CRUD and Filtering', () => {
    it('allows admin to create product and public users to view/filter/search', async () => {
      const createRes = await request(app)
        .post('/api/products')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          categoryId: testCategory.id,
          titleAr: 'قميص رجالي رسمي أبيض',
          titleEn: 'Formal White Men Shirt',
          descriptionAr: 'مصنوع من القطن الخالص 100%',
          descriptionEn: 'Made of 100% pure cotton',
          price: 150.0,
          stock: 30,
          images: ['https://example.com/shirt.jpg']
        });

      expect(createRes.status).toBe(201);
      expect(createRes.body.product.id).toBeDefined();
      const productId = createRes.body.product.id;

      // Get product by id
      const getByIdRes = await request(app).get(`/api/products/${productId}`);
      expect(getByIdRes.status).toBe(200);
      expect(getByIdRes.body.product.titleEn).toBe('Formal White Men Shirt');

      // Filter products by category and search text
      const searchRes = await request(app).get(`/api/products?search=رسمي&categoryId=${testCategory.id}`);
      expect(searchRes.status).toBe(200);
      expect(searchRes.body.products).toHaveLength(1);
      expect(searchRes.body.products[0].titleAr).toBe('قميص رجالي رسمي أبيض');

      // Update product
      const updateRes = await request(app)
        .put(`/api/products/${productId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          price: 135.5
        });

      expect(updateRes.status).toBe(200);
      expect(updateRes.body.product.price).toBe(135.5);

      // Delete product
      const deleteRes = await request(app)
        .delete(`/api/products/${productId}`)
        .set('Authorization', `Bearer ${adminToken}`);

      expect(deleteRes.status).toBe(200);

      const checkDeleted = await request(app).get(`/api/products/${productId}`);
      expect(checkDeleted.status).toBe(404);
    });
  });

  describe('Product validation (REQ-010)', () => {
    const validPayload = () => ({
      categoryId: testCategory.id,
      titleAr: 'قميص',
      titleEn: 'Shirt',
      descriptionAr: 'وصف',
      descriptionEn: 'Description',
      price: 100,
      stock: 5,
      images: []
    });

    const postProduct = (body: Record<string, unknown>) =>
      request(app).post('/api/products').set('Authorization', `Bearer ${adminToken}`).send(body);

    const createValidProduct = async (): Promise<string> => {
      const res = await postProduct(validPayload());
      expect(res.status).toBe(201);
      return res.body.product.id as string;
    };

    const putProduct = (id: string, body: Record<string, unknown>) =>
      request(app).put(`/api/products/${id}`).set('Authorization', `Bearer ${adminToken}`).send(body);

    it.each([0, -5, 'abc', '0x10', '1e3', '', null, true])('rejects invalid price %p on create', async (price) => {
      const res = await postProduct({ ...validPayload(), price });
      expect(res.status).toBe(400);
      expect(res.body.fields.price).toBeDefined();
      expect(res.body.message).toContain('price');
    });

    it('rejects a missing price on create', async () => {
      const { price: _price, ...rest } = validPayload();
      const res = await postProduct(rest);
      expect(res.status).toBe(400);
      expect(res.body.fields.price).toBeDefined();
    });

    it.each([1.5, -1, 'abc', '2.5', null])('rejects invalid stock %p on create', async (stock) => {
      const res = await postProduct({ ...validPayload(), stock });
      expect(res.status).toBe(400);
      expect(res.body.fields.stock).toBeDefined();
    });

    it('rejects empty or blank titles on create and reports each field', async () => {
      const res = await postProduct({ ...validPayload(), titleAr: '', titleEn: '   ' });
      expect(res.status).toBe(400);
      expect(res.body.fields.titleAr).toBeDefined();
      expect(res.body.fields.titleEn).toBeDefined();
    });

    it('rejects a blank categoryId and non-string descriptions on create', async () => {
      const res = await postProduct({ ...validPayload(), categoryId: '  ', descriptionAr: 123 });
      expect(res.status).toBe(400);
      expect(res.body.fields.categoryId).toBeDefined();
      expect(res.body.fields.descriptionAr).toBeDefined();
    });

    it('creates a product with numeric strings and default stock', async () => {
      const { stock: _stock, ...rest } = validPayload();
      const res = await postProduct({ ...rest, price: '49.5' });
      expect(res.status).toBe(201);
      expect(res.body.product.price).toBe(49.5);
      expect(res.body.product.stock).toBe(0);
    });

    it('creates a product with zero stock', async () => {
      const res = await postProduct({ ...validPayload(), stock: 0 });
      expect(res.status).toBe(201);
      expect(res.body.product.stock).toBe(0);
    });

    it.each([0, -1, 'abc', '1e3'])('rejects invalid price %p on update', async (price) => {
      const id = await createValidProduct();
      const res = await putProduct(id, { price });
      expect(res.status).toBe(400);
      expect(res.body.fields.price).toBeDefined();
    });

    it.each([1.5, -2, 'abc'])('rejects invalid stock %p on update', async (stock) => {
      const id = await createValidProduct();
      const res = await putProduct(id, { stock });
      expect(res.status).toBe(400);
      expect(res.body.fields.stock).toBeDefined();
    });

    it('rejects empty titles on update', async () => {
      const id = await createValidProduct();
      const res = await putProduct(id, { titleAr: '', titleEn: ' ' });
      expect(res.status).toBe(400);
      expect(res.body.fields.titleAr).toBeDefined();
      expect(res.body.fields.titleEn).toBeDefined();
    });

    it('rejects a blank categoryId on update', async () => {
      const id = await createValidProduct();
      const res = await putProduct(id, { categoryId: '' });
      expect(res.status).toBe(400);
      expect(res.body.fields.categoryId).toBeDefined();
    });

    it('rejects non-string descriptions on update without erasing the stored value', async () => {
      const id = await createValidProduct();
      const res = await putProduct(id, { descriptionAr: null });
      expect(res.status).toBe(400);
      expect(res.body.fields.descriptionAr).toBeDefined();

      const check = await request(app).get(`/api/products/${id}`);
      expect(check.body.product.descriptionAr).toBe('وصف');
    });

    it('does not modify the product when validation fails', async () => {
      const id = await createValidProduct();
      await putProduct(id, { price: -1, titleEn: 'Changed' });
      const check = await request(app).get(`/api/products/${id}`);
      expect(check.body.product.price).toBe(100);
      expect(check.body.product.titleEn).toBe('Shirt');
    });

    it('still updates a product with a valid payload', async () => {
      const id = await createValidProduct();
      const res = await putProduct(id, { price: '75.25', stock: 0, titleEn: ' New Shirt ' });
      expect(res.status).toBe(200);
      expect(res.body.product.price).toBe(75.25);
      expect(res.body.product.stock).toBe(0);
      expect(res.body.product.titleEn).toBe('New Shirt');
    });

    it('returns 404 for an unknown category on update', async () => {
      const id = await createValidProduct();
      const res = await putProduct(id, { categoryId: crypto.randomUUID() });
      expect(res.status).toBe(404);
    });
  });
});
