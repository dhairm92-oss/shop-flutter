import request from 'supertest';
import crypto from 'crypto';
import { createApp } from '../../app';
import { resetDb, db } from '../../core/db';
import { generateJwt } from '../../core/auth.middleware';
import { NotificationsService } from './notifications.service';
import { ReviewsService } from './reviews.service';

describe('Interactions Suite: Reviews, Notifications and Admin Users (TSK-006)', () => {
  const app = createApp();
  let customerToken: string;
  let customerId: string;
  let customer2Token: string;
  let customer2Id: string;
  let adminToken: string;
  let adminId: string;
  let testProductId: string;
  let categoryId: string;

  beforeAll(() => {
    process.env.JWT_SECRET = process.env.JWT_SECRET || crypto.randomUUID();
  });

  beforeEach(async () => {
    resetDb();

    const customer = await db.user.create({
      data: {
        email: 'customer1@test.com',
        passwordHash: 'secret_hash_1',
        name: 'نورة المطيري',
        role: 'CUSTOMER',
        createdAt: new Date(),
        updatedAt: new Date()
      }
    });
    customerId = customer.id;
    customerToken = generateJwt({ userId: customer.id, email: customer.email, role: customer.role });

    const customer2 = await db.user.create({
      data: {
        email: 'customer2@test.com',
        passwordHash: 'secret_hash_2',
        name: 'ريم القحطاني',
        role: 'CUSTOMER',
        createdAt: new Date(),
        updatedAt: new Date()
      }
    });
    customer2Id = customer2.id;
    customer2Token = generateJwt({ userId: customer2.id, email: customer2.email, role: customer2.role });

    const admin = await db.user.create({
      data: {
        email: 'admin@store.com',
        passwordHash: 'secret_admin_hash',
        name: 'مدير النظام',
        role: 'ADMIN',
        createdAt: new Date(),
        updatedAt: new Date()
      }
    });
    adminId = admin.id;
    adminToken = generateJwt({ userId: admin.id, email: admin.email, role: admin.role });

    const category = await db.category.create({
      data: {
        nameAr: 'عبايات',
        nameEn: 'Abayas',
        slug: 'abayas',
        createdAt: new Date()
      }
    });
    categoryId = category.id;

    const product = await db.product.create({
      data: {
        categoryId: category.id,
        titleAr: 'عباية كلاسيكية سوداء',
        titleEn: 'Classic Black Abaya',
        descriptionAr: 'عباية أنيقة للمناسبات',
        descriptionEn: 'Elegant classic black abaya',
        price: 320,
        stock: 15,
        images: ['https://example.com/abaya.jpg'],
        createdAt: new Date()
      }
    });
    testProductId = product.id;
  });

  describe('Product Reviews API (REQ-007)', () => {
    it('returns empty list for products without reviews initially', async () => {
      const res = await request(app).get(`/api/reviews/product/${testProductId}`);
      expect(res.status).toBe(200);
      expect(res.body.reviews).toEqual([]);
    });

    it('allows authenticated user to submit a review and calculates rating details', async () => {
      const res = await request(app)
        .post('/api/reviews')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({
          productId: testProductId,
          rating: 5,
          comment: 'خامة ممتازة جدا وتفصيل متقن'
        });

      expect(res.status).toBe(201);
      expect(res.body.review.rating).toBe(5);
      expect(res.body.review.comment).toBe('خامة ممتازة جدا وتفصيل متقن');
      expect(res.body.review.user.name).toBe('نورة المطيري');

      const listRes = await request(app).get(`/api/reviews/product/${testProductId}`);
      expect(listRes.status).toBe(200);
      expect(listRes.body.reviews.length).toBe(1);
      expect(listRes.body.reviews[0].comment).toBe('خامة ممتازة جدا وتفصيل متقن');
    });

    it('validates rating boundaries (between 1 and 5)', async () => {
      const tooHigh = await request(app)
        .post('/api/reviews')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({
          productId: testProductId,
          rating: 6,
          comment: 'تقييم غير صحيح'
        });
      expect(tooHigh.status).toBe(400);

      const tooLow = await request(app)
        .post('/api/reviews')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({
          productId: testProductId,
          rating: 0,
          comment: 'تقييم غير صحيح'
        });
      expect(tooLow.status).toBe(400);
    });

    it('requires a non-empty comment', async () => {
      const res = await request(app)
        .post('/api/reviews')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({
          productId: testProductId,
          rating: 4,
          comment: '   '
        });
      expect(res.status).toBe(400);
    });

    it('prevents unauthorized customers from deleting other users reviews', async () => {
      const review = await ReviewsService.createReview(customerId, {
        productId: testProductId,
        rating: 5,
        comment: 'مراجعة أصلية'
      });

      const delRes = await request(app)
        .delete(`/api/reviews/${review.id}`)
        .set('Authorization', `Bearer ${customer2Token}`);
      expect(delRes.status).toBe(403);
    });

    it('allows author to delete their own review', async () => {
      const review = await ReviewsService.createReview(customerId, {
        productId: testProductId,
        rating: 4,
        comment: 'مراجعة سيتم حذفها'
      });

      const delRes = await request(app)
        .delete(`/api/reviews/${review.id}`)
        .set('Authorization', `Bearer ${customerToken}`);
      expect(delRes.status).toBe(200);

      const check = await request(app).get(`/api/reviews/product/${testProductId}`);
      expect(check.body.reviews.length).toBe(0);
    });

    it('allows admin to list and delete any offensive review (REQ-007)', async () => {
      const review = await ReviewsService.createReview(customerId, {
        productId: testProductId,
        rating: 1,
        comment: 'تعليق غير لائق ومخالف'
      });

      const adminList = await request(app)
        .get('/api/admin/reviews')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(adminList.status).toBe(200);
      expect(adminList.body.reviews.length).toBe(1);

      const deleteRes = await request(app)
        .delete(`/api/admin/reviews/${review.id}`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(deleteRes.status).toBe(200);

      const check = await request(app).get(`/api/reviews/product/${testProductId}`);
      expect(check.body.reviews.length).toBe(0);
    });
  });

  describe('Admin reviews list with filters (REQ-014)', () => {
    let secondProductId: string;

    beforeEach(async () => {
      const second = await db.product.create({
        data: {
          categoryId,
          titleAr: 'عباية بيضاء',
          titleEn: 'White Abaya',
          descriptionAr: 'عباية بيضاء خفيفة',
          descriptionEn: 'Light white abaya',
          price: 280,
          stock: 8,
          images: [],
          createdAt: new Date()
        }
      });
      secondProductId = second.id;

      await ReviewsService.createReview(customerId, { productId: testProductId, rating: 5, comment: 'ممتازة' });
      await ReviewsService.createReview(customer2Id, { productId: testProductId, rating: 2, comment: 'متوسطة' });
      await ReviewsService.createReview(customer2Id, { productId: secondProductId, rating: 5, comment: 'رائعة' });
    });

    it('returns every review with the customer name and the product', async () => {
      const res = await request(app)
        .get('/api/admin/reviews')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.total).toBe(3);
      const first = res.body.reviews.find((r: { comment: string }) => r.comment === 'ممتازة');
      expect(first.user.name).toBe('نورة المطيري');
      expect(first.product.titleEn).toBe('Classic Black Abaya');
    });

    it('filters reviews by stars', async () => {
      const res = await request(app)
        .get('/api/admin/reviews?rating=5')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.reviews.length).toBe(2);
      expect(res.body.reviews.every((r: { rating: number }) => r.rating === 5)).toBe(true);
    });

    it('filters reviews by product', async () => {
      const res = await request(app)
        .get(`/api/admin/reviews?productId=${secondProductId}`)
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.reviews.length).toBe(1);
      expect(res.body.reviews[0].product.titleEn).toBe('White Abaya');
    });

    it('combines the stars and product filters', async () => {
      const res = await request(app)
        .get(`/api/admin/reviews?rating=5&productId=${testProductId}`)
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.reviews.length).toBe(1);
      expect(res.body.reviews[0].user.name).toBe('نورة المطيري');
    });

    it('ignores empty filter values', async () => {
      const res = await request(app)
        .get('/api/admin/reviews?rating=&productId=')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.reviews.length).toBe(3);
    });

    it('rejects an invalid stars filter with 400', async () => {
      for (const bad of ['0', '6', 'abc', '2.5']) {
        const res = await request(app)
          .get(`/api/admin/reviews?rating=${bad}`)
          .set('Authorization', `Bearer ${adminToken}`);
        expect(res.status).toBe(400);
      }
    });

    it('forbids customers and rejects anonymous requests', async () => {
      const forbidden = await request(app)
        .get('/api/admin/reviews')
        .set('Authorization', `Bearer ${customerToken}`);
      expect(forbidden.status).toBe(403);

      const anonymous = await request(app).get('/api/admin/reviews');
      expect(anonymous.status).toBe(401);
    });
  });

  describe('Notifications API (REQ-006)', () => {
    it('returns user notifications and unread count', async () => {
      await NotificationsService.createNotification({
        userId: customerId,
        titleAr: 'تحديث الطلب',
        titleEn: 'Order Update',
        bodyAr: 'تم شحن طلبك بنجاح',
        bodyEn: 'Your order has been shipped successfully'
      });
      await NotificationsService.createNotification({
        userId: customerId,
        titleAr: 'عرض خاص',
        titleEn: 'Special Offer',
        bodyAr: 'خصم 20% على قسم الفساتين',
        bodyEn: '20% off on dresses collection'
      });

      const res = await request(app)
        .get('/api/notifications')
        .set('Authorization', `Bearer ${customerToken}`);

      expect(res.status).toBe(200);
      expect(res.body.notifications.length).toBe(2);
      expect(res.body.unreadCount).toBe(2);
    });

    it('allows marking a single notification as read', async () => {
      const notif = await NotificationsService.createNotification({
        userId: customerId,
        titleAr: 'إشعار 1',
        titleEn: 'Notice 1',
        bodyAr: 'محتوى 1',
        bodyEn: 'Body 1'
      });

      const readRes = await request(app)
        .patch(`/api/notifications/${notif.id}/read`)
        .set('Authorization', `Bearer ${customerToken}`);

      expect(readRes.status).toBe(200);
      expect(readRes.body.notification.isRead).toBe(true);

      const check = await request(app)
        .get('/api/notifications')
        .set('Authorization', `Bearer ${customerToken}`);
      expect(check.body.unreadCount).toBe(0);
    });

    it('allows marking all notifications as read at once', async () => {
      await NotificationsService.createNotification({
        userId: customerId,
        titleAr: 'إشعار أ',
        titleEn: 'Notice A',
        bodyAr: 'محتوى أ',
        bodyEn: 'Body A'
      });
      await NotificationsService.createNotification({
        userId: customerId,
        titleAr: 'إشعار ب',
        titleEn: 'Notice B',
        bodyAr: 'محتوى ب',
        bodyEn: 'Body B'
      });

      const readAllRes = await request(app)
        .patch('/api/notifications/read-all')
        .set('Authorization', `Bearer ${customerToken}`);

      expect(readAllRes.status).toBe(200);
      expect(readAllRes.body.updatedCount).toBe(2);

      const check = await request(app)
        .get('/api/notifications')
        .set('Authorization', `Bearer ${customerToken}`);
      expect(check.body.unreadCount).toBe(0);
    });

    it('prevents user from modifying or viewing another users notifications', async () => {
      const notif = await NotificationsService.createNotification({
        userId: customerId,
        titleAr: 'سري',
        titleEn: 'Secret',
        bodyAr: 'رسالة خاصة',
        bodyEn: 'Private message'
      });

      const patchOther = await request(app)
        .patch(`/api/notifications/${notif.id}/read`)
        .set('Authorization', `Bearer ${customer2Token}`);
      expect(patchOther.status).toBe(404);
    });
  });

  describe('Admin Users API (REQ-007)', () => {
    it('allows administrators to view list of all users without exposing passwords', async () => {
      const res = await request(app)
        .get('/api/admin/users')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.users.length).toBe(3);
      const foundAdmin = res.body.users.find((u: { email: string }) => u.email === 'admin@store.com');
      expect(foundAdmin).toBeDefined();
      expect(foundAdmin.passwordHash).toBeUndefined();
      expect(foundAdmin.id).toBe(adminId);
    });

    it('forbids regular customers from accessing admin users directory', async () => {
      const res = await request(app)
        .get('/api/admin/users')
        .set('Authorization', `Bearer ${customerToken}`);

      expect(res.status).toBe(403);
    });

    it('rejects unauthenticated requests to admin users directory', async () => {
      const res = await request(app).get('/api/admin/users');
      expect(res.status).toBe(401);
    });
  });
});
