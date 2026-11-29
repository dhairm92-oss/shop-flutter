import request from 'supertest';
import crypto from 'crypto';
import { createApp } from '../../app';
import { resetDb, db } from '../../core/db';
import { generateJwt } from '../../core/auth.middleware';

describe('Commerce Suite: Cart, Favorites, Addresses, and Orders (TSK-005)', () => {
  const app = createApp();
  let customerToken: string;
  let customerId: string;
  let adminToken: string;
  let testProductId: string;
  let testProduct2Id: string;

  beforeAll(() => {
    process.env.JWT_SECRET = process.env.JWT_SECRET || crypto.randomUUID();
  });

  afterAll(async () => {
    await db.$disconnect();
  });

  beforeEach(async () => {
    resetDb();

    const customer = await db.user.create({
      data: {
        email: 'customer@test.com',
        passwordHash: 'hashed_password',
        name: 'سارة أحمد',
        role: 'CUSTOMER',
        createdAt: new Date(),
        updatedAt: new Date()
      }
    });
    customerId = customer.id;
    customerToken = generateJwt({ userId: customer.id, email: customer.email, role: customer.role });

    const admin = await db.user.create({
      data: {
        email: 'admin@test.com',
        passwordHash: 'hashed_password',
        name: 'مدير المتجر',
        role: 'ADMIN',
        createdAt: new Date(),
        updatedAt: new Date()
      }
    });
    adminToken = generateJwt({ userId: admin.id, email: admin.email, role: admin.role });

    const category = await db.category.create({
      data: {
        nameAr: 'فساتين',
        nameEn: 'Dresses',
        slug: 'dresses',
        createdAt: new Date()
      }
    });

    const product1 = await db.product.create({
      data: {
        categoryId: category.id,
        titleAr: 'فستان صيفي أنيق',
        titleEn: 'Summer Floral Dress',
        descriptionAr: 'فستان صيفي رائع',
        descriptionEn: 'Elegant floral summer dress',
        price: 250,
        stock: 10,
        images: ['https://example.com/dress.jpg'],
        createdAt: new Date()
      }
    });
    testProductId = product1.id;

    const product2 = await db.product.create({
      data: {
        categoryId: category.id,
        titleAr: 'وشاح حريري',
        titleEn: 'Silk Scarf',
        descriptionAr: 'وشاح ناعم فاخر',
        descriptionEn: 'Soft luxury silk scarf',
        price: 80,
        stock: 5,
        images: ['https://example.com/scarf.jpg'],
        createdAt: new Date()
      }
    });
    testProduct2Id = product2.id;
  });

  describe('Cart API (REQ-004)', () => {
    it('initially returns an empty cart with accurate zero totals', async () => {
      const res = await request(app)
        .get('/api/cart')
        .set('Authorization', `Bearer ${customerToken}`);

      expect(res.status).toBe(200);
      expect(res.body.items).toEqual([]);
      expect(res.body.totalQuantity).toBe(0);
      expect(res.body.total).toBe(0);
    });

    it('adds items with size, color, quantity and calculates subtotal accurately', async () => {
      const addRes = await request(app)
        .post('/api/cart/items')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({
          productId: testProductId,
          quantity: 2,
          size: 'M',
          color: 'Blue'
        });

      expect(addRes.status).toBe(201);
      expect(addRes.body.item.quantity).toBe(2);
      expect(addRes.body.item.size).toBe('M');
      expect(addRes.body.item.color).toBe('Blue');

      const cartRes = await request(app)
        .get('/api/cart')
        .set('Authorization', `Bearer ${customerToken}`);

      expect(cartRes.status).toBe(200);
      expect(cartRes.body.items.length).toBe(1);
      expect(cartRes.body.totalQuantity).toBe(2);
      expect(cartRes.body.subtotal).toBe(500); // 250 * 2
      expect(cartRes.body.total).toBe(500);
    });

    it('merges quantities when identical item (same size & color) is added again', async () => {
      await request(app)
        .post('/api/cart/items')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ productId: testProductId, quantity: 1, size: 'L', color: 'Red' });

      await request(app)
        .post('/api/cart/items')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ productId: testProductId, quantity: 2, size: 'L', color: 'Red' });

      const cartRes = await request(app)
        .get('/api/cart')
        .set('Authorization', `Bearer ${customerToken}`);

      expect(cartRes.status).toBe(200);
      expect(cartRes.body.items.length).toBe(1);
      expect(cartRes.body.items[0].quantity).toBe(3);
      expect(cartRes.body.total).toBe(750); // 250 * 3
    });

    it('rejects adding quantity exceeding stock', async () => {
      const res = await request(app)
        .post('/api/cart/items')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ productId: testProduct2Id, quantity: 100 });

      expect(res.status).toBe(400);
      expect(res.body.error).toContain('stock');
    });

    it('updates quantity and options of an existing cart item', async () => {
      const addRes = await request(app)
        .post('/api/cart/items')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ productId: testProductId, quantity: 1, size: 'S', color: 'White' });

      const itemId = addRes.body.item.id;

      const patchRes = await request(app)
        .patch(`/api/cart/items/${itemId}`)
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ quantity: 3, size: 'XL' });

      expect(patchRes.status).toBe(200);
      expect(patchRes.body.item.quantity).toBe(3);
      expect(patchRes.body.item.size).toBe('XL');

      const cartRes = await request(app)
        .get('/api/cart')
        .set('Authorization', `Bearer ${customerToken}`);
      expect(cartRes.body.total).toBe(750); // 250 * 3
    });

    it('deletes an item from the cart', async () => {
      const addRes = await request(app)
        .post('/api/cart/items')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ productId: testProductId, quantity: 1 });

      const itemId = addRes.body.item.id;

      const delRes = await request(app)
        .delete(`/api/cart/items/${itemId}`)
        .set('Authorization', `Bearer ${customerToken}`);

      expect(delRes.status).toBe(200);

      const cartRes = await request(app)
        .get('/api/cart')
        .set('Authorization', `Bearer ${customerToken}`);
      expect(cartRes.body.items.length).toBe(0);
    });
  });

  describe('Favorites API (REQ-003)', () => {
    it('toggles a product into favorites and then removes it', async () => {
      const addFav = await request(app)
        .post('/api/favorites/toggle')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ productId: testProductId });

      expect(addFav.status).toBe(200);
      expect(addFav.body.favorited).toBe(true);

      const listFav = await request(app)
        .get('/api/favorites')
        .set('Authorization', `Bearer ${customerToken}`);

      expect(listFav.status).toBe(200);
      expect(listFav.body.favorites.length).toBe(1);
      expect(listFav.body.favorites[0].productId).toBe(testProductId);
      expect(listFav.body.favorites[0].product.titleAr).toBe('فستان صيفي أنيق');

      const removeFav = await request(app)
        .post('/api/favorites/toggle')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ productId: testProductId });

      expect(removeFav.status).toBe(200);
      expect(removeFav.body.favorited).toBe(false);

      const listFavAfter = await request(app)
        .get('/api/favorites')
        .set('Authorization', `Bearer ${customerToken}`);
      expect(listFavAfter.body.favorites.length).toBe(0);
    });
  });

  describe('Address Management API (REQ-005)', () => {
    it('creates first address and automatically sets it as default', async () => {
      const res = await request(app)
        .post('/api/addresses')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({
          title: 'المنزل',
          city: 'الرياض',
          street: 'طريق الملك فهد، حي الملقا',
          phone: '+966500000000'
        });

      expect(res.status).toBe(201);
      expect(res.body.address.isDefault).toBe(true);
      expect(res.body.address.city).toBe('الرياض');
    });

    it('sets a new default address and unsets previous default', async () => {
      const addr1 = await request(app)
        .post('/api/addresses')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({
          title: 'المنزل',
          city: 'جدة',
          street: 'شارع التحلية',
          phone: '+966511111111'
        });

      const addr2 = await request(app)
        .post('/api/addresses')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({
          title: 'العمل',
          city: 'الرياض',
          street: 'حي العليا',
          phone: '+966522222222',
          isDefault: true
        });

      expect(addr2.status).toBe(201);
      expect(addr2.body.address.isDefault).toBe(true);

      const list = await request(app)
        .get('/api/addresses')
        .set('Authorization', `Bearer ${customerToken}`);

      const firstAddr = list.body.addresses.find((a: { id: string }) => a.id === addr1.body.address.id);
      const secondAddr = list.body.addresses.find((a: { id: string }) => a.id === addr2.body.address.id);

      expect(firstAddr.isDefault).toBe(false);
      expect(secondAddr.isDefault).toBe(true);
    });
  });

  describe('Orders and Mock Checkout (REQ-005)', () => {
    let addressId: string;

    beforeEach(async () => {
      const addr = await db.address.create({
        data: {
          userId: customerId,
          title: 'المنزل',
          city: 'الرياض',
          street: 'حي الياسمين',
          phone: '+966500000001',
          isDefault: true
        }
      });
      addressId = addr.id;
    });

    it('performs complete mock checkout from cart and creates order with status PENDING', async () => {
      await request(app)
        .post('/api/cart/items')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ productId: testProductId, quantity: 2, size: 'M', color: 'Black' });

      await request(app)
        .post('/api/cart/items')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ productId: testProduct2Id, quantity: 1, size: 'Standard', color: 'Gold' });

      const checkoutRes = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({
          addressId,
          paymentMethod: 'MADA'
        });

      expect(checkoutRes.status).toBe(201);
      expect(checkoutRes.body.order.status).toBe('PENDING');
      expect(checkoutRes.body.order.totalAmount).toBe(580); // (250 * 2) + (80 * 1)
      expect(checkoutRes.body.order.paymentStatus).toBe('PAID_MADA');
      expect(checkoutRes.body.order.items.length).toBe(2);

      // Cart should now be empty
      const cartCheck = await request(app)
        .get('/api/cart')
        .set('Authorization', `Bearer ${customerToken}`);
      expect(cartCheck.body.items.length).toBe(0);

      // Product stock must be deducted
      const p1 = await db.product.findUnique({ where: { id: testProductId } });
      expect(p1?.stock).toBe(8); // 10 - 2

      // Notification must have been issued for customer
      const notifs = await db.notification.findMany({ where: { userId: customerId } });
      expect(notifs.length).toBeGreaterThan(0);
    });

    it('allows user to track orders and retrieve order details', async () => {
      await request(app)
        .post('/api/cart/items')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ productId: testProductId, quantity: 1 });

      const checkoutRes = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ addressId });

      const orderId = checkoutRes.body.order.id;

      const listRes = await request(app)
        .get('/api/orders')
        .set('Authorization', `Bearer ${customerToken}`);

      expect(listRes.status).toBe(200);
      expect(listRes.body.orders.length).toBe(1);

      const detailRes = await request(app)
        .get(`/api/orders/${orderId}`)
        .set('Authorization', `Bearer ${customerToken}`);

      expect(detailRes.status).toBe(200);
      expect(detailRes.body.order.id).toBe(orderId);
      expect(detailRes.body.order.items.length).toBe(1);
      expect(detailRes.body.order.items[0].product.titleAr).toBe('فستان صيفي أنيق');
    });

    it('allows admin to view all orders and update order status', async () => {
      await request(app)
        .post('/api/cart/items')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ productId: testProductId, quantity: 1 });

      const checkoutRes = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ addressId });

      const orderId = checkoutRes.body.order.id;

      const adminListRes = await request(app)
        .get('/api/admin/orders')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(adminListRes.status).toBe(200);
      expect(adminListRes.body.orders.length).toBeGreaterThanOrEqual(1);

      const statusUpdateRes = await request(app)
        .patch(`/api/admin/orders/${orderId}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'PROCESSING' });

      expect(statusUpdateRes.status).toBe(200);
      expect(statusUpdateRes.body.order.status).toBe('PROCESSING');

      // Customer cannot access admin orders endpoint
      const forbiddenRes = await request(app)
        .get('/api/admin/orders')
        .set('Authorization', `Bearer ${customerToken}`);

      expect(forbiddenRes.status).toBe(403);
    });
  });
});
