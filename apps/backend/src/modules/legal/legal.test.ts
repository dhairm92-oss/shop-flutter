import crypto from 'crypto';
import request from 'supertest';
import { app } from '../../app';
import { db } from '../../core/db';
import { generateJwt } from '../../core/auth.middleware';
import { LegalService } from './legal.service';

const adminHeader = crypto.randomBytes(24).toString('hex');
const previousAdminValue = process.env.ADMIN_PASSWORD;

beforeAll(() => {
  process.env.ADMIN_PASSWORD = adminHeader;
});

afterAll(async () => {
  if (previousAdminValue === undefined) {
    delete process.env.ADMIN_PASSWORD;
  } else {
    process.env.ADMIN_PASSWORD = previousAdminValue;
  }
  await LegalService.disconnect();
});

describe('public legal endpoints', () => {
  it('lists the seeded terms, privacy and cookie documents', async () => {
    const res = await request(app).get('/api/legal');
    expect(res.status).toBe(200);
    const slugs = (res.body.documents as { slug: string }[]).map(d => d.slug);
    expect(slugs).toEqual(expect.arrayContaining(['terms', 'privacy', 'cookies']));
  });

  it('returns a document by slug', async () => {
    const res = await request(app).get('/api/legal/privacy');
    expect(res.status).toBe(200);
    expect(res.body.document.slug).toBe('privacy');
    expect(res.body.document.content.length).toBeGreaterThan(0);
  });

  it('serves pages stored in the LegalPolicy table with an ISO updatedAt', async () => {
    const stored = await db.legalPolicy.create({
      data: { slug: 'warranty', title: 'Warranty', content: 'One year warranty.', updatedAt: new Date() }
    });
    try {
      const res = await request(app).get('/api/legal/warranty');
      expect(res.status).toBe(200);
      expect(res.body.document).toEqual({
        id: stored.id,
        slug: 'warranty',
        title: 'Warranty',
        content: 'One year warranty.',
        updatedAt: stored.updatedAt.toISOString()
      });
    } finally {
      await db.legalPolicy.delete({ where: { id: stored.id } });
    }
  });

  it('returns 404 for an unknown slug', async () => {
    const res = await request(app).get('/api/legal/does-not-exist');
    expect(res.status).toBe(404);
  });
});

describe('admin legal endpoints', () => {
  it('rejects requests without admin credentials', async () => {
    const res = await request(app)
      .post('/api/admin/legal')
      .send({ slug: 'blocked', title: 'Blocked', content: 'Nope.' });
    expect(res.status).toBe(401);
  });

  it('rejects a wrong admin header', async () => {
    const res = await request(app)
      .post('/api/admin/legal')
      .set('x-admin-token', crypto.randomBytes(8).toString('hex'))
      .send({ slug: 'blocked', title: 'Blocked', content: 'Nope.' });
    expect(res.status).toBe(401);
  });

  it('creates, updates and deletes a document with the admin header', async () => {
    const created = await request(app)
      .post('/api/admin/legal')
      .set('x-admin-token', adminHeader)
      .send({ slug: 'returns', title: 'Returns', content: 'Returns within 14 days.' });
    expect(created.status).toBe(201);
    const id = created.body.document.id as string;

    const duplicate = await request(app)
      .post('/api/admin/legal')
      .set('x-admin-token', adminHeader)
      .send({ slug: 'returns', title: 'Again', content: 'Duplicate.' });
    expect(duplicate.status).toBe(409);

    const invalid = await request(app)
      .post('/api/admin/legal')
      .set('x-admin-token', adminHeader)
      .send({ slug: 'Bad Slug', title: 'Bad', content: 'Bad.' });
    expect(invalid.status).toBe(400);

    const updated = await request(app)
      .put(`/api/admin/legal/${id}`)
      .set('x-admin-token', adminHeader)
      .send({ title: 'Returns Policy' });
    expect(updated.status).toBe(200);
    expect(updated.body.document.title).toBe('Returns Policy');
    const stored = await db.legalPolicy.findFirst({ where: { id } });
    expect(stored?.title).toBe('Returns Policy');

    const fetched = await request(app).get('/api/legal/returns');
    expect(fetched.status).toBe(200);
    expect(fetched.body.document.title).toBe('Returns Policy');

    const removed = await request(app).delete(`/api/admin/legal/${id}`).set('x-admin-token', adminHeader);
    expect(removed.status).toBe(200);

    const gone = await request(app).get('/api/legal/returns');
    expect(gone.status).toBe(404);
    expect(await db.legalPolicy.findFirst({ where: { slug: 'returns' } })).toBeNull();
  });

  it('accepts a signed-in administrator', async () => {
    const admin = await db.user.create({
      data: {
        email: `legal-admin-${crypto.randomUUID()}@fashion.com`,
        name: 'Legal Admin',
        passwordHash: '!',
        role: 'ADMIN',
        createdAt: new Date(),
        updatedAt: new Date()
      }
    });
    const adminBearer = generateJwt({ userId: admin.id, email: admin.email, role: admin.role });

    const created = await request(app)
      .post('/api/admin/legal')
      .set('Authorization', `Bearer ${adminBearer}`)
      .send({ slug: 'shipping', title: 'Shipping', content: 'Ships in 3 days.' });
    expect(created.status).toBe(201);

    const removed = await request(app)
      .delete(`/api/admin/legal/${created.body.document.id as string}`)
      .set('Authorization', `Bearer ${adminBearer}`);
    expect(removed.status).toBe(200);
  });

  it('returns 404 when updating or deleting a missing document', async () => {
    const updated = await request(app)
      .put('/api/admin/legal/missing-id')
      .set('x-admin-token', adminHeader)
      .send({ title: 'X' });
    expect(updated.status).toBe(404);

    const removed = await request(app).delete('/api/admin/legal/missing-id').set('x-admin-token', adminHeader);
    expect(removed.status).toBe(404);
  });
});
