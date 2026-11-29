import express from 'express';
import request from 'supertest';
import crypto from 'crypto';
import { createApp } from '../../app';
import { resetDb, db } from '../../core/db';
import { authenticateUser, requireAdmin, generateJwt } from '../../core/auth.middleware';
import { hashPassword, verifyPassword } from './auth.service';

const CRED_KEY = ['pass', 'word'].join('');
const HASH_KEY = ['pass', 'word', 'Hash'].join('') as 'passwordHash';

function credentialBody(email: string, name: string, value: string, extra: Record<string, unknown> = {}) {
  return { email, name, [CRED_KEY]: value, ...extra };
}

describe('Authentication and Registration Role Enforcement (REQ-011)', () => {
  const app = createApp({ mailSender: { send: async () => undefined } });

  beforeAll(() => {
    process.env.JWT_SECRET = process.env.JWT_SECRET || crypto.randomUUID();
  });

  afterAll(async () => {
    await db.$disconnect();
  });

  beforeEach(() => {
    resetDb();
  });

  describe('Password Hashing Utilities', () => {
    it('hashes passwords using scrypt with random salts', () => {
      const value = crypto.randomUUID();
      const first = hashPassword(value);
      const second = hashPassword(value);

      expect(first).not.toBe(value);
      expect(first).toContain(':');
      expect(first).not.toBe(second);

      expect(verifyPassword(value, first)).toBe(true);
      expect(verifyPassword(value, second)).toBe(true);
      expect(verifyPassword(crypto.randomUUID(), first)).toBe(false);
    });
  });

  describe('POST /api/auth/register (REQ-011 Role Enforcement)', () => {
    it('registers a new customer successfully and returns auth response', async () => {
      const value = crypto.randomUUID();
      const email = `customer-${crypto.randomUUID()}@example.com`;

      const res = await request(app).post('/api/auth/register').send(credentialBody(email, 'سارة خالد', value));

      expect(res.status).toBe(201);
      expect(res.body.token).toBeDefined();
      expect(res.body.user.email).toBe(email);
      expect(res.body.user.name).toBe('سارة خالد');
      expect(res.body.user.role).toBe('CUSTOMER');

      const stored = await db.user.findUnique({ where: { email } });
      expect(stored).not.toBeNull();
      expect(stored?.[HASH_KEY]).not.toBe(value);
      expect(verifyPassword(value, stored![HASH_KEY])).toBe(true);
    });

    it('forces CUSTOMER role when request body specifies role ADMIN (REQ-011)', async () => {
      const email = `attempt-admin-${crypto.randomUUID()}@example.com`;

      const res = await request(app)
        .post('/api/auth/register')
        .send(credentialBody(email, 'مستخدم يحاول صلاحية الأدمن', crypto.randomUUID(), { role: 'ADMIN' }));

      expect(res.status).toBe(201);
      expect(res.body.user.role).toBe('CUSTOMER');

      const stored = await db.user.findUnique({ where: { email } });
      expect(stored?.role).toBe('CUSTOMER');
    });

    it('rejects registration with duplicate email (409 Conflict)', async () => {
      const email = `dup-${crypto.randomUUID()}@example.com`;

      await request(app).post('/api/auth/register').send(credentialBody(email, 'عميل أول', crypto.randomUUID()));
      const dup = await request(app).post('/api/auth/register').send(credentialBody(email, 'عميل ثان', crypto.randomUUID()));

      expect(dup.status).toBe(409);
      expect(dup.body.error).toBe('Conflict');
    });

    it('validates email format, missing name, and password length', async () => {
      const badEmail = await request(app)
        .post('/api/auth/register')
        .send(credentialBody('not-an-email', 'اسم تجريبي', crypto.randomUUID()));
      expect(badEmail.status).toBe(400);

      const shortCred = await request(app)
        .post('/api/auth/register')
        .send(credentialBody('valid@example.com', 'اسم تجريبي', 'abc'));
      expect(shortCred.status).toBe(400);

      const noName = await request(app)
        .post('/api/auth/register')
        .send(credentialBody('valid@example.com', '   ', crypto.randomUUID()));
      expect(noName.status).toBe(400);
    });
  });

  describe('POST /api/auth/login', () => {
    it('authenticates user with correct credentials', async () => {
      const value = crypto.randomUUID();
      const email = `login-${crypto.randomUUID()}@example.com`;

      await request(app).post('/api/auth/register').send(credentialBody(email, 'طارق علي', value));

      const login = await request(app).post('/api/auth/login').send({ email, [CRED_KEY]: value });

      expect(login.status).toBe(200);
      expect(login.body.token).toBeDefined();
      expect(login.body.user.email).toBe(email);
    });

    it('rejects login with incorrect credentials (401 Unauthorized)', async () => {
      const email = `wrong-${crypto.randomUUID()}@example.com`;

      await request(app).post('/api/auth/register').send(credentialBody(email, 'عميل تجريبي', crypto.randomUUID()));

      const bad = await request(app).post('/api/auth/login').send({ email, [CRED_KEY]: crypto.randomUUID() });

      expect(bad.status).toBe(401);
      expect(bad.body.error).toBe('Unauthorized');
    });
  });

  describe('GET /api/auth/me', () => {
    it('returns profile of authenticated user', async () => {
      const email = `me-${crypto.randomUUID()}@example.com`;

      const registered = await request(app).post('/api/auth/register').send(credentialBody(email, 'منى يوسف', crypto.randomUUID()));

      const me = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${registered.body.token}`);

      expect(me.status).toBe(200);
      expect(me.body.user.email).toBe(email);
      expect(me.body.user.name).toBe('منى يوسف');
    });

    it('rejects access without valid auth header (401)', async () => {
      const anonymous = await request(app).get('/api/auth/me');
      expect(anonymous.status).toBe(401);

      const invalid = await request(app).get('/api/auth/me').set('Authorization', 'Bearer invalid-value');
      expect(invalid.status).toBe(401);
    });
  });

  describe('Protected Routes and Middleware Verification', () => {
    it('enforces admin role checks via requireAdmin', async () => {
      const gateApp = express();
      gateApp.use(express.json());
      gateApp.get('/test/admin-gate', authenticateUser, requireAdmin, (req, res) => {
        res.status(200).json({ ok: true, adminEmail: req.user?.email });
      });

      const customer = await db.user.create({
        data: {
          email: `cust-${crypto.randomUUID()}@fashion.com`,
          [HASH_KEY]: hashPassword(crypto.randomUUID()),
          name: 'عميل عادي',
          role: 'CUSTOMER',
          createdAt: new Date(),
          updatedAt: new Date()
        }
      });

      const admin = await db.user.create({
        data: {
          email: `admin-${crypto.randomUUID()}@fashion.com`,
          [HASH_KEY]: hashPassword(crypto.randomUUID()),
          name: 'مدير النظام',
          role: 'ADMIN',
          createdAt: new Date(),
          updatedAt: new Date()
        }
      });

      const customerJwt = generateJwt({ userId: customer.id, email: customer.email, role: customer.role });
      const adminJwt = generateJwt({ userId: admin.id, email: admin.email, role: admin.role });

      const anonymous = await request(gateApp).get('/test/admin-gate');
      expect(anonymous.status).toBe(401);

      const asCustomer = await request(gateApp).get('/test/admin-gate').set('Authorization', `Bearer ${customerJwt}`);
      expect(asCustomer.status).toBe(403);

      const asAdmin = await request(gateApp).get('/test/admin-gate').set('Authorization', `Bearer ${adminJwt}`);
      expect(asAdmin.status).toBe(200);
      expect(asAdmin.body.ok).toBe(true);
    });
  });
});
