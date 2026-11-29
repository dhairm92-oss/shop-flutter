import crypto from 'crypto';
import express, { Express } from 'express';
import fs from 'fs';
import os from 'os';
import path from 'path';
import request from 'supertest';
import { PrismaClient } from '@prisma/client';
import { AddressesRepository } from './addresses.repository';
import { createAddressesRouter } from './addresses.router';
import { MAX_ADDRESSES, StoreAddress } from './addresses.service';

const ADMIN_HEADER = 'x-admin-token';
const DEVICE_HEADER = 'x-device-id';
const TEMPLATE_DB = path.resolve(__dirname, '../../../prisma/test.db');

describe('store address endpoints', () => {
  let dir: string;
  let client: PrismaClient;
  let app: Express;
  let adminKey: string;
  let previousKey: string | undefined;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'addresses-test-'));
    const file = path.join(dir, 'store.db');
    fs.copyFileSync(TEMPLATE_DB, file);
    client = new PrismaClient({ datasources: { db: { url: `file:${file.replace(/\\/g, '/')}` } } });
    app = express();
    app.use(express.json());
    app.use('/api', createAddressesRouter(new AddressesRepository(client)));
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

  function add(body: Record<string, unknown>, device = 'dev-1') {
    return request(app).post('/api/store/addresses').set(DEVICE_HEADER, device).send(body);
  }

  const HOME = { title: 'Home', fullAddress: '925 S Chugach St APT 10, Alaska 99645' };
  const OFFICE = { title: 'Office', fullAddress: '2438 6th Ave, Ketchikan, Alaska 99901' };

  it('starts empty and needs the device header', async () => {
    const res = await request(app).get('/api/store/addresses').set(DEVICE_HEADER, 'dev-1');
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([]);
    expect((await request(app).get('/api/store/addresses')).status).toBe(400);
  });

  it('saves an address and makes the first one the default', async () => {
    const res = await add({ ...HOME, latitude: 61.2, longitude: -149.9 });
    expect(res.status).toBe(201);
    expect(res.body.data).toEqual({
      id: expect.any(String),
      title: 'Home',
      fullAddress: HOME.fullAddress,
      latitude: 61.2,
      longitude: -149.9,
      isDefault: true,
      createdAt: expect.any(String)
    });
    const second = await add(OFFICE);
    expect(second.body.data.isDefault).toBe(false);
    expect(second.body.data.latitude).toBeNull();
  });

  it('lists the default address first', async () => {
    await add(HOME);
    await add(OFFICE);
    await add({ title: 'Flat', fullAddress: '1 Main St', isDefault: true });
    const res = await request(app).get('/api/store/addresses').set(DEVICE_HEADER, 'dev-1');
    expect(res.body.data.map((a: StoreAddress) => a.title)).toEqual(['Flat', 'Home', 'Office']);
    expect(res.body.data.filter((a: StoreAddress) => a.isDefault)).toHaveLength(1);
  });

  it('rejects missing fields, bad coordinates and too long texts', async () => {
    expect((await add({ fullAddress: 'x' })).status).toBe(400);
    expect((await add({ title: 'Home' })).status).toBe(400);
    expect((await add({ ...HOME, latitude: 123 })).status).toBe(400);
    expect((await add({ ...HOME, longitude: 'far' })).status).toBe(400);
    expect((await add({ ...HOME, isDefault: 'yes' })).status).toBe(400);
    expect((await add({ title: 'x'.repeat(41), fullAddress: 'y' })).status).toBe(400);
  });

  it('limits the saved addresses of a device', async () => {
    for (let i = 0; i < MAX_ADDRESSES; i += 1) {
      expect((await add({ title: `A${i}`, fullAddress: `Street ${i}` })).status).toBe(201);
    }
    expect((await add(HOME)).status).toBe(400);
    expect((await add(HOME, 'dev-2')).status).toBe(201);
  });

  it('changes the default address', async () => {
    await add(HOME);
    const office = await add(OFFICE);
    const res = await request(app)
      .post(`/api/store/addresses/${office.body.data.id}/default`)
      .set(DEVICE_HEADER, 'dev-1');
    expect(res.status).toBe(200);
    expect(res.body.data[0].title).toBe('Office');
    expect(res.body.data[0].isDefault).toBe(true);
    expect(res.body.data[1].isDefault).toBe(false);
  });

  it('deleting the default address makes the oldest one the default', async () => {
    const home = await add(HOME);
    await add(OFFICE);
    const res = await request(app).delete(`/api/store/addresses/${home.body.data.id}`).set(DEVICE_HEADER, 'dev-1');
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0]).toMatchObject({ title: 'Office', isDefault: true });
  });

  it('keeps each device addresses private', async () => {
    const mine = await add(HOME, 'dev-1');
    const id = mine.body.data.id as string;
    expect((await request(app).get('/api/store/addresses').set(DEVICE_HEADER, 'dev-2')).body.data).toEqual([]);
    expect((await request(app).post(`/api/store/addresses/${id}/default`).set(DEVICE_HEADER, 'dev-2')).status).toBe(404);
    expect((await request(app).delete(`/api/store/addresses/${id}`).set(DEVICE_HEADER, 'dev-2')).status).toBe(404);
  });

  describe('admin endpoints', () => {
    it('needs the admin token', async () => {
      expect((await request(app).get('/api/admin/store/addresses')).status).toBe(401);
    });

    it('lists the addresses of every device and removes one', async () => {
      await add(HOME, 'dev-1');
      await add(OFFICE, 'dev-2');
      const list = await request(app).get('/api/admin/store/addresses').set(ADMIN_HEADER, adminKey);
      expect(list.status).toBe(200);
      expect(list.body.data.map((a: { deviceId: string }) => a.deviceId).sort()).toEqual(['dev-1', 'dev-2']);

      const first = list.body.data[0];
      const removed = await request(app).delete(`/api/admin/store/addresses/${first.id}`).set(ADMIN_HEADER, adminKey);
      expect(removed.status).toBe(200);
      expect(removed.body.data.id).toBe(first.id);
      const after = await request(app).get('/api/admin/store/addresses').set(ADMIN_HEADER, adminKey);
      expect(after.body.data).toHaveLength(1);
      expect((await request(app).delete('/api/admin/store/addresses/nope').set(ADMIN_HEADER, adminKey)).status).toBe(404);
    });
  });
});
