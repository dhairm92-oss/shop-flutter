import crypto from 'crypto';
import express, { Express } from 'express';
import fs from 'fs';
import os from 'os';
import path from 'path';
import request from 'supertest';
import { PrismaClient } from '@prisma/client';
import { StorefrontRepository } from '../storefront/storefront.repository';
import { createStorefrontRouter } from '../storefront/storefront.router';
import { CartRepository } from './cart.repository';
import { createCartRouter } from './cart.router';
import { CartLine, SHIPPING_FEE, summarise } from './cart.service';

const ADMIN_HEADER = 'x-admin-token';
const DEVICE_HEADER = 'x-device-id';
const TEMPLATE_DB = path.resolve(__dirname, '../../../prisma/test.db');
const IMAGE = '/images/test-image-a.png';

function line(quantity: number, unitPrice: number): CartLine {
  return {
    id: 'l',
    itemId: 'i',
    title: 't',
    image: '',
    size: 'M',
    quantity,
    unitPrice,
    price: '',
    lineTotal: quantity * unitPrice
  };
}

describe('summarise', () => {
  it('has no shipping fee for an empty cart', () => {
    expect(summarise([])).toMatchObject({ count: 0, subtotal: 0, vat: 0, shippingFee: 0, total: 0 });
  });

  it('adds the shipping fee to the sub-total', () => {
    const cart = summarise([line(2, 1190), line(1, 1100), line(1, 1290)]);
    expect(cart.count).toBe(4);
    expect(cart.subtotal).toBe(4770);
    expect(cart.shippingFee).toBe(SHIPPING_FEE);
    expect(cart.total).toBe(4850);
  });
});

describe('store cart endpoints', () => {
  let dir: string;
  let client: PrismaClient;
  let app: Express;
  let adminKey: string;
  let previousKey: string | undefined;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cart-test-'));
    const file = path.join(dir, 'store.db');
    fs.copyFileSync(TEMPLATE_DB, file);
    client = new PrismaClient({ datasources: { db: { url: `file:${file.replace(/\\/g, '/')}` } } });
    app = express();
    app.use(express.json());
    app.use('/api', createStorefrontRouter(new StorefrontRepository(client)));
    app.use('/api', createCartRouter(new CartRepository(client)));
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

  async function addItem(slogan = 'Regular Fit Test', price = '$ 100'): Promise<string> {
    const res = await request(app)
      .post('/api/admin/store/items')
      .set(ADMIN_HEADER, adminKey)
      .send({ regularFitSlogan: slogan, price, image: IMAGE, category: 'Tshirts' });
    expect(res.status).toBe(201);
    return res.body.data.id as string;
  }

  function put(itemId: string, body: Record<string, unknown> = {}, device = 'dev-1') {
    return request(app)
      .post('/api/store/cart')
      .set(DEVICE_HEADER, device)
      .send({ itemId, ...body });
  }

  it('starts empty', async () => {
    const res = await request(app).get('/api/store/cart').set(DEVICE_HEADER, 'dev-1');
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ items: [], count: 0, subtotal: 0, shippingFee: 0, total: 0 });
  });

  it('needs the device header', async () => {
    const res = await request(app).get('/api/store/cart');
    expect(res.status).toBe(400);
  });

  it('adds an item with the first size by default and shows the totals', async () => {
    const id = await addItem('Regular Fit Black', '$ 1,290');
    const res = await put(id);
    expect(res.status).toBe(201);
    expect(res.body.data.items).toEqual([
      {
        id: expect.any(String),
        itemId: id,
        title: 'Regular Fit Black',
        image: IMAGE,
        size: 'S',
        quantity: 1,
        unitPrice: 1290,
        price: '$ 1,290',
        lineTotal: 1290
      }
    ]);
    expect(res.body.data).toMatchObject({ count: 1, subtotal: 1290, vat: 0, shippingFee: 80, total: 1370 });
  });

  it('adds the same item and size again by raising the quantity, a new size as a new line', async () => {
    const id = await addItem();
    await put(id, { size: 'M' });
    await put(id, { size: 'M', quantity: 2 });
    const res = await put(id, { size: 'L' });
    const items = res.body.data.items as CartLine[];
    expect(items).toHaveLength(2);
    expect(items.find(entry => entry.size === 'M')?.quantity).toBe(3);
    expect(items.find(entry => entry.size === 'L')?.quantity).toBe(1);
    expect(res.body.data.count).toBe(4);
  });

  it('rejects unknown items, unknown sizes and bad quantities', async () => {
    const id = await addItem();
    expect((await put('missing')).status).toBe(404);
    expect((await put(id, { size: 'XXL' })).status).toBe(400);
    expect((await put(id, { quantity: 0 })).status).toBe(400);
    expect((await put(id, { quantity: 1.5 })).status).toBe(400);
    expect((await put(id, { quantity: 100 })).status).toBe(400);
    expect((await request(app).post('/api/store/cart').set(DEVICE_HEADER, 'dev-1').send({})).status).toBe(400);
  });

  it('changes the quantity and removes a line', async () => {
    const id = await addItem('A', '$ 50');
    const added = await put(id);
    const lineId = added.body.data.items[0].id as string;

    const changed = await request(app)
      .put(`/api/store/cart/${lineId}`)
      .set(DEVICE_HEADER, 'dev-1')
      .send({ quantity: 3 });
    expect(changed.status).toBe(200);
    expect(changed.body.data).toMatchObject({ count: 3, subtotal: 150, total: 230 });

    const bad = await request(app)
      .put(`/api/store/cart/${lineId}`)
      .set(DEVICE_HEADER, 'dev-1')
      .send({ quantity: 0 });
    expect(bad.status).toBe(400);

    const removed = await request(app).delete(`/api/store/cart/${lineId}`).set(DEVICE_HEADER, 'dev-1');
    expect(removed.status).toBe(200);
    expect(removed.body.data).toMatchObject({ items: [], count: 0, total: 0 });
  });

  it('keeps each device cart private', async () => {
    const id = await addItem();
    const mine = await put(id, {}, 'dev-1');
    const lineId = mine.body.data.items[0].id as string;
    expect((await request(app).get('/api/store/cart').set(DEVICE_HEADER, 'dev-2')).body.data.items).toEqual([]);
    expect(
      (await request(app).put(`/api/store/cart/${lineId}`).set(DEVICE_HEADER, 'dev-2').send({ quantity: 2 })).status
    ).toBe(404);
    expect((await request(app).delete(`/api/store/cart/${lineId}`).set(DEVICE_HEADER, 'dev-2')).status).toBe(404);
  });

  it('drops lines whose item was deleted from the store', async () => {
    const keep = await addItem('Keep', '$ 10');
    const gone = await addItem('Gone', '$ 20');
    await put(keep);
    await put(gone);
    await request(app).delete(`/api/admin/store/items/${gone}`).set(ADMIN_HEADER, adminKey);
    const res = await request(app).get('/api/store/cart').set(DEVICE_HEADER, 'dev-1');
    expect(res.body.data.items).toHaveLength(1);
    expect(res.body.data.items[0].title).toBe('Keep');
    expect(await client.storeCartItem.count()).toBe(1);
  });

  describe('admin endpoints', () => {
    it('needs the admin token', async () => {
      const res = await request(app).get('/api/admin/store/cart');
      expect(res.status).toBe(401);
    });

    it('lists the lines of every device and removes one', async () => {
      const id = await addItem('Regular Fit Polo', '$ 1,100');
      await put(id, { size: 'M' }, 'dev-1');
      await put(id, { size: 'L', quantity: 2 }, 'dev-2');

      const list = await request(app).get('/api/admin/store/cart').set(ADMIN_HEADER, adminKey);
      expect(list.status).toBe(200);
      expect(list.body.data).toHaveLength(2);
      expect(list.body.data[0]).toEqual({
        id: expect.any(String),
        deviceId: 'dev-1',
        itemId: id,
        itemTitle: 'Regular Fit Polo',
        size: 'M',
        quantity: 1,
        createdAt: expect.any(String)
      });

      const removed = await request(app)
        .delete(`/api/admin/store/cart/${list.body.data[0].id}`)
        .set(ADMIN_HEADER, adminKey);
      expect(removed.status).toBe(200);
      expect(removed.body.data.deviceId).toBe('dev-1');
      const after = await request(app).get('/api/admin/store/cart').set(ADMIN_HEADER, adminKey);
      expect(after.body.data).toHaveLength(1);
      const missing = await request(app).delete('/api/admin/store/cart/nope').set(ADMIN_HEADER, adminKey);
      expect(missing.status).toBe(404);
    });
  });
  describe('orders', () => {
    async function fill(): Promise<void> {
      const a = await addItem('Regular Fit Black', '$ 1,290');
      const b = await addItem('Regular Fit Polo', '$ 1,100');
      await put(a, { size: 'M', quantity: 2 });
      await put(b, { size: 'L' });
    }

    function order(body: Record<string, unknown>, device = 'dev-1') {
      return request(app).post('/api/store/orders').set(DEVICE_HEADER, device).send(body);
    }

    it('turns the cart into an order and empties the cart', async () => {
      await fill();
      const res = await order({ paymentMethod: 'cash' });
      expect(res.status).toBe(201);
      expect(res.body.data).toMatchObject({
        paymentMethod: 'cash',
        status: 'PLACED',
        count: 3,
        subtotal: 3680,
        vat: 0,
        shippingFee: 80,
        total: 3760,
        deviceId: 'dev-1'
      });
      expect(res.body.data.items).toHaveLength(2);
      expect(res.body.data.items[0]).toMatchObject({ title: 'Regular Fit Black', size: 'M', quantity: 2, lineTotal: 2580 });

      const cart = await request(app).get('/api/store/cart').set(DEVICE_HEADER, 'dev-1');
      expect(cart.body.data.items).toEqual([]);
    });

    it('keeps the delivery address of the order', async () => {
      await fill();
      const res = await order({ paymentMethod: 'cash', address: '  Home - 925 S Chugach St  ' });
      expect(res.body.data.address).toBe('Home - 925 S Chugach St');
    });

    it('keeps the other devices carts', async () => {
      const id = await addItem();
      await put(id, {}, 'dev-1');
      await put(id, {}, 'dev-2');
      await order({ paymentMethod: 'card' }, 'dev-1');
      const other = await request(app).get('/api/store/cart').set(DEVICE_HEADER, 'dev-2');
      expect(other.body.data.items).toHaveLength(1);
    });

    it('rejects an empty cart, a bad payment method and a missing device', async () => {
      expect((await order({ paymentMethod: 'cash' })).status).toBe(400);
      await fill();
      expect((await order({ paymentMethod: 'bitcoin' })).status).toBe(400);
      expect((await order({})).status).toBe(400);
      expect((await request(app).post('/api/store/orders').send({ paymentMethod: 'cash' })).status).toBe(400);
      const cart = await request(app).get('/api/store/cart').set(DEVICE_HEADER, 'dev-1');
      expect(cart.body.data.items).toHaveLength(2);
    });

    it('keeps the prices of the order even if the item changes later', async () => {
      const id = await addItem('Old Name', '$ 100');
      await put(id);
      const placed = await order({ paymentMethod: 'pay' });
      await request(app)
        .put(`/api/admin/store/items/${id}`)
        .set(ADMIN_HEADER, adminKey)
        .send({ regularFitSlogan: 'New Name', price: '$ 999' });
      const list = await request(app).get('/api/store/orders').set(DEVICE_HEADER, 'dev-1');
      expect(list.body.data).toHaveLength(1);
      expect(list.body.data[0].id).toBe(placed.body.data.id);
      expect(list.body.data[0].items[0]).toMatchObject({ title: 'Old Name', unitPrice: 100 });
      expect(list.body.data[0].total).toBe(180);
    });

    it('keeps the picture of each ordered item and the device rating', async () => {
      const id = await addItem('Rated Shirt');
      await put(id);
      await order({ paymentMethod: 'cash' });
      const before = await request(app).get('/api/store/orders').set(DEVICE_HEADER, 'dev-1');
      expect(before.body.data[0].items[0]).toMatchObject({ image: expect.stringContaining('test-image-a.png'), rating: null });
      await request(app).post(`/api/store/items/${id}/reviews`).set(DEVICE_HEADER, 'dev-1').send({ rating: 4, comment: 'Nice' });
      const after = await request(app).get('/api/store/orders').set(DEVICE_HEADER, 'dev-1');
      expect(after.body.data[0].items[0].rating).toBe(4);
      const other = await request(app).get('/api/store/orders').set(DEVICE_HEADER, 'dev-2');
      expect(other.body.data).toEqual([]);
    });

    it('lets the admin move an order along and rejects bad statuses', async () => {
      const id = await addItem();
      await put(id);
      const placed = await order({ paymentMethod: 'cash' });
      const url = `/api/admin/store/orders/${placed.body.data.id}/status`;
      expect((await request(app).patch(url).send({ status: 'PACKING' })).status).toBe(401);
      const moved = await request(app).patch(url).set(ADMIN_HEADER, adminKey).send({ status: 'in_transit' });
      expect(moved.status).toBe(200);
      expect(moved.body.data.status).toBe('IN_TRANSIT');
      const list = await request(app).get('/api/store/orders').set(DEVICE_HEADER, 'dev-1');
      expect(list.body.data[0].status).toBe('IN_TRANSIT');
      expect((await request(app).patch(url).set(ADMIN_HEADER, adminKey).send({ status: 'LOST' })).status).toBe(400);
      expect((await request(app).patch('/api/admin/store/orders/nope/status').set(ADMIN_HEADER, adminKey).send({ status: 'PACKING' })).status).toBe(404);
    });

    it('lists the orders of every device for the admin only', async () => {
      const id = await addItem();
      await put(id, {}, 'dev-1');
      await put(id, {}, 'dev-2');
      await order({ paymentMethod: 'cash' }, 'dev-1');
      await order({ paymentMethod: 'card' }, 'dev-2');
      expect((await request(app).get('/api/admin/store/orders')).status).toBe(401);
      const res = await request(app).get('/api/admin/store/orders').set(ADMIN_HEADER, adminKey);
      expect(res.status).toBe(200);
      expect(res.body.data.map((entry: { deviceId: string }) => entry.deviceId).sort()).toEqual(['dev-1', 'dev-2']);
    });
    describe('couriers', () => {
      const COURIERS = '/api/admin/store/couriers';

      async function hire(name: string, phone = ''): Promise<{ id: string; token: string }> {
        const res = await request(app).post(COURIERS).set(ADMIN_HEADER, adminKey).send({ name, phone });
        expect(res.status).toBe(201);
        return res.body.data;
      }

      async function place(device: string): Promise<{ id: string; courierName: string; courierPhone: string }> {
        const id = await addItem();
        await put(id, {}, device);
        const res = await order({ paymentMethod: 'cash' }, device);
        return res.body.data;
      }

      it('lets the admin add, pause and remove couriers', async () => {
        expect((await request(app).get(COURIERS)).status).toBe(401);
        expect((await request(app).post(COURIERS).set(ADMIN_HEADER, adminKey).send({ name: ' ' })).status).toBe(400);
        expect((await request(app).post(COURIERS).set(ADMIN_HEADER, adminKey).send({ name: 'Sam', phone: 'abc' })).status).toBe(400);
        const sam = await hire('Sam', '+970 599 111 222');
        expect(sam.token).toHaveLength(32);
        const list = await request(app).get(COURIERS).set(ADMIN_HEADER, adminKey);
        expect(list.body.data).toMatchObject([{ name: 'Sam', phone: '+970 599 111 222', active: true, ongoing: 0 }]);
        const paused = await request(app).patch(`${COURIERS}/${sam.id}`).set(ADMIN_HEADER, adminKey).send({ active: false });
        expect(paused.body.data.active).toBe(false);
        expect((await request(app).patch(`${COURIERS}/${sam.id}`).set(ADMIN_HEADER, adminKey).send({ active: 'no' })).status).toBe(400);
        expect((await request(app).patch(`${COURIERS}/nope`).set(ADMIN_HEADER, adminKey).send({ active: true })).status).toBe(404);
        expect((await request(app).delete(`${COURIERS}/${sam.id}`).set(ADMIN_HEADER, adminKey)).status).toBe(200);
        expect((await request(app).delete(`${COURIERS}/${sam.id}`).set(ADMIN_HEADER, adminKey)).status).toBe(404);
      });

      it('hands every new order to the courier with the fewest orders and tells the customer', async () => {
        await hire('Ali', '0599000001');
        await hire('Omar', '0599000002');
        const first = await place('dev-1');
        const second = await place('dev-2');
        const third = await place('dev-3');
        expect(first).toMatchObject({ courierName: 'Ali', courierPhone: '0599000001' });
        expect(second.courierName).toBe('Omar');
        expect(third.courierName).toBe('Ali');
        const bell = await request(app).get('/api/store/notifications').set(DEVICE_HEADER, 'dev-2');
        expect(bell.body.data.map((entry: { kind: string }) => entry.kind)).toContain('COURIER_ASSIGNED');
        expect(bell.body.data.find((entry: { kind: string }) => entry.kind === 'COURIER_ASSIGNED').detail).toBe('Omar');
      });

      it('keeps the pin of the delivery address on the order and shows it to the courier', async () => {
        const ali = await hire('Ali');
        await client.storeAddress.create({
          data: { deviceId: 'dev-1', title: 'Home', fullAddress: 'Main St, Hebron', latitude: 31.53, longitude: 35.09 }
        });
        const id = await addItem();
        await put(id, {}, 'dev-1');
        const placed = await order({ paymentMethod: 'cash', address: 'Main St, Hebron' }, 'dev-1');
        expect(placed.body.data).toMatchObject({ destLat: 31.53, destLng: 35.09, courierLat: null, courierLng: null });
        const seen = await request(app).get('/api/courier/orders').set('x-courier-token', ali.token);
        expect(seen.body.data.orders[0]).toMatchObject({ destLat: 31.53, destLng: 35.09 });
        const plain = await place('dev-2');
        expect(plain).toMatchObject({ destLat: null, destLng: null });
      });

      it('shows the courier position to the customer only while the order is picked up or on its way', async () => {
        const ali = await hire('Ali');
        const mine = await place('dev-1');
        const send = (body: Record<string, unknown>, token = ali.token) =>
          request(app).post('/api/courier/location').set('x-courier-token', token).send(body);
        const customer = async () =>
          (await request(app).get('/api/store/orders').set(DEVICE_HEADER, 'dev-1')).body.data[0];

        expect((await send({ lat: 31.5, lng: 35.1 }, 'wrong')).status).toBe(401);
        expect((await send({ lat: 'x', lng: 35.1 })).status).toBe(400);
        expect((await send({ lat: 95, lng: 35.1 })).status).toBe(400);
        expect((await send({ lat: 31.5, lng: 35.1 })).status).toBe(200);
        // not picked up yet: the customer sees no position
        expect(await customer()).toMatchObject({ courierLat: null, courierLng: null, courierLocatedAt: '' });

        await request(app).post(`/api/courier/orders/${mine.id}/status`).set('x-courier-token', ali.token).send({ status: 'PICKED' });
        await send({ lat: 31.51, lng: 35.11 });
        const live = await customer();
        expect(live).toMatchObject({ courierLat: 31.51, courierLng: 35.11 });
        expect(live.courierLocatedAt).not.toBe('');

        await request(app).post(`/api/courier/orders/${mine.id}/status`).set('x-courier-token', ali.token).send({ status: 'IN_TRANSIT' });
        await request(app).post(`/api/courier/orders/${mine.id}/status`).set('x-courier-token', ali.token).send({ status: 'DELIVERED' });
        expect(await customer()).toMatchObject({ courierLat: null, courierLng: null });
      });

      it('skips paused couriers and leaves the order open when nobody is on duty', async () => {
        const ali = await hire('Ali');
        await request(app).patch(`${COURIERS}/${ali.id}`).set(ADMIN_HEADER, adminKey).send({ active: false });
        const placed = await place('dev-1');
        expect(placed.courierName).toBe('');
      });

      it('shows the courier only their own orders and lets them move each one forward in order', async () => {
        const ali = await hire('Ali');
        const omar = await hire('Omar');
        const mine = await place('dev-1');
        const theirs = await place('dev-2');
        const asAli = (path: string) => request(app).get(`/api/courier${path}`).set('x-courier-token', ali.token);
        const move = (id: string, status: string, token = ali.token) =>
          request(app).post(`/api/courier/orders/${id}/status`).set('x-courier-token', token).send({ status });

        expect((await request(app).get('/api/courier/orders')).status).toBe(401);
        expect((await request(app).get('/api/courier/orders').set('x-courier-token', 'wrong')).status).toBe(401);
        const seen = await asAli('/orders');
        expect(seen.body.data.name).toBe('Ali');
        expect(seen.body.data.orders.map((entry: { id: string }) => entry.id)).toEqual([mine.id]);
        expect(JSON.stringify(seen.body.data)).not.toContain('dev-1');

        expect((await move(mine.id, 'DELIVERED')).status).toBe(400);
        expect((await move(mine.id, 'CANCELLED')).status).toBe(400);
        expect((await move(theirs.id, 'PICKED')).status).toBe(404);
        expect((await move(mine.id, 'PICKED')).body.data.status).toBe('PICKED');
        expect((await move(mine.id, 'PICKED')).status).toBe(400);
        expect((await move(mine.id, 'IN_TRANSIT')).body.data.status).toBe('IN_TRANSIT');
        expect((await move(mine.id, 'DELIVERED')).body.data.status).toBe('DELIVERED');
        expect((await asAli('/orders')).body.data.orders).toEqual([]);

        const customer = await request(app).get('/api/store/orders').set(DEVICE_HEADER, 'dev-1');
        expect(customer.body.data[0].status).toBe('DELIVERED');
        const kinds = (await request(app).get('/api/store/notifications').set(DEVICE_HEADER, 'dev-1')).body.data.map(
          (entry: { kind: string }) => entry.kind
        );
        expect(kinds).toEqual(expect.arrayContaining(['ORDER_PICKED', 'ORDER_IN_TRANSIT', 'ORDER_DELIVERED']));

        await request(app).patch(`${COURIERS}/${omar.id}`).set(ADMIN_HEADER, adminKey).send({ active: false });
        expect((await move(theirs.id, 'PICKED', omar.token)).status).toBe(401);
      });

      it('serves the courier page', async () => {
        const res = await request(app).get('/api/courier');
        expect(res.status).toBe(200);
        expect(res.headers['content-type']).toContain('text/html');
        expect(res.text).toContain('x-courier-token');
      });
    });
  });
});
