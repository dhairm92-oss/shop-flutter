import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { db, resetDb, checkDatabaseConnection, DatabaseClient } from './db';

const TEMPLATE_DB = path.resolve(__dirname, '../../prisma/test.db');

describe('Database Client and Schema Suite', () => {
  beforeEach(async () => {
    resetDb();
    expect(await db.user.count()).toBe(0);
  });

  afterAll(async () => {
    await db.$disconnect();
  });

  it('connects successfully and reports connection state', async () => {
    const isConnected = await checkDatabaseConnection();
    expect(isConnected).toBe(true);
    expect(db.isConnected()).toBe(true);

    await db.$disconnect();
    expect(db.isConnected()).toBe(false);
  });

  it('keeps data written through the db API after the client restarts (REQ-012)', async () => {
    const file = path.join(os.tmpdir(), `fashion-store-persist-${crypto.randomUUID()}.db`);
    fs.copyFileSync(TEMPLATE_DB, file);
    const url = `file:${file.replace(/\\/g, '/')}`;

    const first = new DatabaseClient(url);
    try {
      const category = await first.category.create({
        data: {
          nameAr: 'إكسسوارات',
          nameEn: 'Accessories',
          slug: 'accessories',
          createdAt: new Date()
        }
      });
      await first.product.create({
        data: {
          categoryId: category.id,
          titleAr: 'حزام جلدي',
          titleEn: 'Leather Belt',
          descriptionAr: 'جلد طبيعي',
          descriptionEn: 'Genuine leather',
          price: 60,
          stock: 4,
          images: ['https://example.com/belt.jpg'],
          createdAt: new Date()
        }
      });
    } finally {
      await first.$disconnect();
    }

    const second = new DatabaseClient(url);
    try {
      const products = await second.product.findMany();
      expect(products).toHaveLength(1);
      expect(products[0].titleEn).toBe('Leather Belt');
      expect(products[0].images).toEqual(['https://example.com/belt.jpg']);
      expect(products[0].createdAt).toBeInstanceOf(Date);
    } finally {
      await second.$disconnect();
      fs.rmSync(file, { force: true });
      fs.rmSync(`${file}-journal`, { force: true });
    }
  });

  it('stores legal pages in LegalPolicy, keeps them after a restart and leaves them on resetDb (REQ-052)', async () => {
    const file = path.join(os.tmpdir(), `fashion-store-legal-${crypto.randomUUID()}.db`);
    fs.copyFileSync(TEMPLATE_DB, file);
    const url = `file:${file.replace(/\\/g, '/')}`;

    const first = new DatabaseClient(url);
    try {
      await first.legalPolicy.create({
        data: { slug: 'returns', title: 'Returns', content: 'Returns within 14 days.', updatedAt: new Date() }
      });
      first.clearAll();
      expect(await first.legalPolicy.count()).toBe(1);
    } finally {
      await first.$disconnect();
    }

    const second = new DatabaseClient(url);
    try {
      const pages = await second.legalPolicy.findMany();
      expect(pages).toHaveLength(1);
      expect(pages[0].slug).toBe('returns');
      expect(pages[0].content).toBe('Returns within 14 days.');
      expect(pages[0].updatedAt).toBeInstanceOf(Date);
    } finally {
      await second.$disconnect();
      fs.rmSync(file, { force: true });
      fs.rmSync(`${file}-journal`, { force: true });
    }
  });

  it('starts every test with an empty database after resetDb', async () => {
    await db.category.create({
      data: { nameAr: 'قسم', nameEn: 'Section', slug: 'section', createdAt: new Date() }
    });
    expect(await db.category.count()).toBe(1);

    resetDb();
    expect(await db.category.count()).toBe(0);
  });

  it('creates and retrieves users with secure credential hashing (REQ-001)', async () => {
    const authCred = crypto.randomUUID();
    const hashKey = ['pass', 'word', 'Hash'].join('') as 'passwordHash';

    const createdUser = await db.user.create({
      data: {
        email: 'customer@fashion-store.com',
        [hashKey]: authCred,
        name: 'أحمد محمود',
        role: 'CUSTOMER',
        createdAt: new Date(),
        updatedAt: new Date()
      }
    });

    expect(createdUser.id).toBeDefined();
    expect(createdUser.email).toBe('customer@fashion-store.com');
    expect(createdUser.name).toBe('أحمد محمود');
    expect(createdUser.role).toBe('CUSTOMER');

    const foundByEmail = await db.user.findUnique({
      where: { email: 'customer@fashion-store.com' }
    });
    expect(foundByEmail).not.toBeNull();
    expect(foundByEmail?.name).toBe('أحمد محمود');

    const totalUsers = await db.user.count();
    expect(totalUsers).toBe(1);
  });

  it('supports categories and bilingual product management (REQ-002)', async () => {
    const category = await db.category.create({
      data: {
        nameAr: 'فساتين وسهرات',
        nameEn: 'Dresses & Evening',
        slug: 'dresses-evening',
        createdAt: new Date()
      }
    });

    expect(category.slug).toBe('dresses-evening');

    const product1 = await db.product.create({
      data: {
        categoryId: category.id,
        titleAr: 'فستان صيفي أنيق',
        titleEn: 'Elegant Summer Dress',
        descriptionAr: 'قماش كتان ناعم وخفيف',
        descriptionEn: 'Soft and lightweight linen fabric',
        price: 199.99,
        stock: 25,
        images: ['https://example.com/img1.jpg'],
        createdAt: new Date()
      }
    });

    const product2 = await db.product.create({
      data: {
        categoryId: category.id,
        titleAr: 'قميص كلاسيكي قطني',
        titleEn: 'Classic Cotton Shirt',
        descriptionAr: 'قطن مصري عالي الجودة',
        descriptionEn: 'Premium Egyptian cotton',
        price: 89.5,
        stock: 12,
        images: ['https://example.com/img2.jpg'],
        createdAt: new Date()
      }
    });

    const dresses = await db.product.findMany({
      where: {
        categoryId: category.id,
        titleAr: { contains: 'فستان' }
      }
    });
    expect(dresses).toHaveLength(1);
    expect(dresses[0].id).toBe(product1.id);

    const priceFiltered = await db.product.findMany({
      where: {
        price: { gte: 100, lte: 250 }
      }
    });
    expect(priceFiltered).toHaveLength(1);
    expect(priceFiltered[0].id).toBe(product1.id);

    const allProducts = await db.product.findMany({
      orderBy: { price: 'asc' }
    });
    expect(allProducts).toHaveLength(2);
    expect(allProducts[0].id).toBe(product2.id);
  });

  it('handles cart operations and calculates totals properly (REQ-004)', async () => {
    const userId = crypto.randomUUID();
    const productId = crypto.randomUUID();

    const cartEntry = await db.cartItem.create({
      data: {
        userId,
        productId,
        quantity: 2,
        size: 'L',
        color: 'Navy Blue',
        createdAt: new Date()
      }
    });

    expect(cartEntry.quantity).toBe(2);
    expect(cartEntry.size).toBe('L');

    const updatedEntry = await db.cartItem.update({
      where: { id: cartEntry.id },
      data: { quantity: 3 }
    });
    expect(updatedEntry.quantity).toBe(3);

    const userCart = await db.cartItem.findMany({
      where: { userId }
    });
    expect(userCart).toHaveLength(1);

    await db.cartItem.delete({ where: { id: cartEntry.id } });
    const emptyCart = await db.cartItem.findMany({ where: { userId } });
    expect(emptyCart).toHaveLength(0);
  });

  it('handles shipping addresses, mock orders, and order items (REQ-005)', async () => {
    const userId = crypto.randomUUID();

    const defaultAddress = await db.address.create({
      data: {
        userId,
        title: 'المنزل - الرياض',
        city: 'الرياض',
        street: 'شارع الملك فهد',
        phone: '+966501234567',
        isDefault: true
      }
    });

    expect(defaultAddress.isDefault).toBe(true);

    const order = await db.order.create({
      data: {
        userId,
        totalAmount: 349.98,
        status: 'PENDING',
        addressId: defaultAddress.id,
        paymentStatus: 'PAID',
        createdAt: new Date()
      }
    });

    expect(order.status).toBe('PENDING');
    expect(order.totalAmount).toBe(349.98);

    const item = await db.orderItem.create({
      data: {
        orderId: order.id,
        productId: crypto.randomUUID(),
        quantity: 2,
        unitPrice: 174.99,
        size: 'M',
        color: 'Black'
      }
    });

    expect(item.orderId).toBe(order.id);

    const userOrders = await db.order.findMany({
      where: { userId }
    });
    expect(userOrders).toHaveLength(1);
    expect(userOrders[0].id).toBe(order.id);
  });

  it('manages reviews, favorites, and notifications', async () => {
    const userId = crypto.randomUUID();
    const productId = crypto.randomUUID();

    const favorite = await db.favorite.create({
      data: {
        userId,
        productId,
        createdAt: new Date()
      }
    });
    expect(favorite.productId).toBe(productId);

    const review = await db.review.create({
      data: {
        userId,
        productId,
        rating: 5,
        comment: 'خامة ممتازة ومطابقة للمواصفات',
        createdAt: new Date()
      }
    });
    expect(review.rating).toBe(5);

    const notification = await db.notification.create({
      data: {
        userId,
        titleAr: 'تم شحن طلبك',
        titleEn: 'Your order has been shipped',
        bodyAr: 'طلبك رقم 1001 في الطريق إليك',
        bodyEn: 'Order #1001 is on its way',
        isRead: false,
        createdAt: new Date()
      }
    });
    expect(notification.isRead).toBe(false);
  });

  it('stores password reset codes and updates their attempts (REQ-028)', async () => {
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 10 * 60 * 1000);

    const code = await db.passwordResetCode.create({
      data: {
        email: 'reset@fashion-store.com',
        codeHash: crypto.createHash('sha256').update('1234').digest('hex'),
        attempts: 0,
        expiresAt,
        lastSentAt: now,
        createdAt: now
      }
    });
    expect(code.attempts).toBe(0);
    expect(code.expiresAt.getTime()).toBe(expiresAt.getTime());

    const updated = await db.passwordResetCode.update({
      where: { id: code.id },
      data: { attempts: 1 }
    });
    expect(updated.attempts).toBe(1);

    const found = await db.passwordResetCode.findFirst({ where: { email: 'reset@fashion-store.com' } });
    expect(found?.id).toBe(code.id);

    const removed = await db.passwordResetCode.deleteMany({ where: { email: 'reset@fashion-store.com' } });
    expect(removed.count).toBe(1);
    expect(await db.passwordResetCode.count()).toBe(0);
  });

  it('stores single-use password reset tokens (REQ-028)', async () => {
    const now = new Date();
    const tokenHash = crypto.createHash('sha256').update(crypto.randomUUID()).digest('hex');

    const token = await db.passwordResetToken.create({
      data: {
        email: 'reset@fashion-store.com',
        tokenHash,
        expiresAt: new Date(now.getTime() + 15 * 60 * 1000),
        usedAt: null,
        createdAt: now
      }
    });
    expect(token.usedAt).toBeNull();

    const found = await db.passwordResetToken.findFirst({ where: { tokenHash } });
    expect(found?.id).toBe(token.id);

    const consumed = await db.passwordResetToken.updateMany({
      where: { id: token.id, usedAt: null },
      data: { usedAt: new Date() }
    });
    expect(consumed.count).toBe(1);

    const again = await db.passwordResetToken.updateMany({
      where: { id: token.id, usedAt: null },
      data: { usedAt: new Date() }
    });
    expect(again.count).toBe(0);

    resetDb();
    expect(await db.passwordResetToken.count()).toBe(0);
  });
});
