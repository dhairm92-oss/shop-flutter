import crypto from 'crypto';
import { StorefrontError } from '../storefront/storefront.service';
import { parseImages, formatPrice, parsePrice } from '../storefront/storefront.mapper';
import type { ProductRecord } from '../storefront/storefront.mapper';
import { CartRecord, CartRepository, CourierRecord, NotificationRecord, OrderRecord } from './cart.repository';

/** Flat shipping fee charged on every non-empty cart (the Figma My Cart shows $ 80). */
export const SHIPPING_FEE = 80;
/** VAT percentage added to the sub-total (the Figma My Cart shows 0%). */
export const VAT_PERCENT = 0;
export const MAX_QUANTITY = 99;

export interface CartLine {
  id: string;
  itemId: string;
  title: string;
  image: string;
  size: string;
  quantity: number;
  unitPrice: number;
  price: string;
  lineTotal: number;
}

export interface Cart {
  items: CartLine[];
  count: number;
  subtotal: number;
  vatPercent: number;
  vat: number;
  shippingFee: number;
  total: number;
}

export const PAYMENT_METHODS = ['card', 'cash', 'pay'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export interface OrderLine {
  itemId: string;
  title: string;
  /** The first picture of the item when it was ordered ('' for orders placed before pictures were kept). */
  image: string;
  size: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  /** The review this device gave the item (1 to 5), or null: only filled by the device's own orders list. */
  rating?: number | null;
}

/** Where an order is: the app shows PLACED/PACKING/PICKED/IN_TRANSIT as ongoing and DELIVERED as completed. */
export const ORDER_STATUSES = ['PLACED', 'PACKING', 'PICKED', 'IN_TRANSIT', 'DELIVERED', 'CANCELLED'] as const;

export interface StoreOrder {
  id: string;
  deviceId: string;
  paymentMethod: string;
  address: string;
  status: string;
  /** The courier the admin assigned ('' until one is). */
  courierName: string;
  courierPhone: string;
  items: OrderLine[];
  count: number;
  subtotal: number;
  vat: number;
  shippingFee: number;
  total: number;
  /** The pin of the delivery address (null when the address has none). */
  destLat: number | null;
  destLng: number | null;
  /** Where the courier is right now: only while the order is picked up or on its way (else null / ''). */
  courierLat: number | null;
  courierLng: number | null;
  courierLocatedAt: string;
  createdAt: string;
}

function parseOrderLines(raw: string): OrderLine[] {
  try {
    const value = JSON.parse(raw) as unknown;
    if (!Array.isArray(value)) return [];
    return (value as OrderLine[]).map(line => ({ ...line, image: typeof line.image === 'string' ? line.image : '' }));
  } catch {
    return [];
  }
}

/** One line under the bell. The app words it (and translates it) from the kind: ORDER_<STATUS> or COURIER_ASSIGNED. */
export interface StoreNotification {
  id: string;
  kind: string;
  orderId: string;
  /** The courier's name for COURIER_ASSIGNED, '' otherwise. */
  detail: string;
  read: boolean;
  createdAt: string;
}

function toStoreNotification(record: NotificationRecord): StoreNotification {
  return {
    id: record.id,
    kind: record.kind,
    orderId: record.orderId,
    detail: record.detail,
    read: record.read,
    createdAt: record.createdAt.toISOString()
  };
}

/** The courier's position is shown to the customer only while the courier is carrying that order. */
const LIVE_STATUSES = ['PICKED', 'IN_TRANSIT'];

function toStoreOrder(record: OrderRecord, courier?: CourierRecord): StoreOrder {
  const items = parseOrderLines(record.items);
  const live =
    courier !== undefined && LIVE_STATUSES.includes(record.status) && courier.lat !== null && courier.lng !== null;
  return {
    id: record.id,
    deviceId: record.deviceId,
    paymentMethod: record.paymentMethod,
    address: record.address,
    status: record.status,
    courierName: record.courierName ?? '',
    courierPhone: record.courierPhone ?? '',
    items,
    count: items.reduce((sum, line) => sum + line.quantity, 0),
    subtotal: record.subtotal,
    vat: record.vat,
    shippingFee: record.shippingFee,
    total: record.total,
    destLat: record.destLat ?? null,
    destLng: record.destLng ?? null,
    courierLat: live ? courier.lat : null,
    courierLng: live ? courier.lng : null,
    courierLocatedAt: live && courier.locatedAt ? courier.locatedAt.toISOString() : '',
    createdAt: record.createdAt.toISOString()
  };
}

export interface AdminCartEntry {
  id: string;
  deviceId: string;
  itemId: string;
  itemTitle: string;
  size: string;
  quantity: number;
  createdAt: string;
}

function money(value: number): number {
  return Math.round(value * 100) / 100;
}

function requiredText(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new StorefrontError(400, `${field} is required`);
  }
  return value.trim();
}

function validQuantity(value: unknown): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > MAX_QUANTITY) {
    throw new StorefrontError(400, `quantity must be a whole number from 1 to ${MAX_QUANTITY}`);
  }
  return value;
}

/** Totals for the given lines: sub-total, VAT, shipping (only when the cart has items) and total. */
export function summarise(items: CartLine[]): Cart {
  const subtotal = money(items.reduce((sum, line) => sum + line.lineTotal, 0));
  const vat = money((subtotal * VAT_PERCENT) / 100);
  const shippingFee = items.length === 0 ? 0 : SHIPPING_FEE;
  return {
    items,
    count: items.reduce((sum, line) => sum + line.quantity, 0),
    subtotal,
    vatPercent: VAT_PERCENT,
    vat,
    shippingFee,
    total: money(subtotal + vat + shippingFee)
  };
}

/** A delivery person as the admin sees them. */
export interface StoreCourier {
  id: string;
  name: string;
  phone: string;
  /** The secret that makes up the courier's personal link. */
  token: string;
  active: boolean;
  /** How many orders the courier is carrying right now. */
  ongoing: number;
  createdAt: string;
}

/** What the courier's own page sees of an order (no customer device id). */
export interface CourierOrder {
  id: string;
  status: string;
  address: string;
  paymentMethod: string;
  total: number;
  count: number;
  titles: string[];
  /** The pin of the delivery address, for the courier's map link (null when none). */
  destLat: number | null;
  destLng: number | null;
  createdAt: string;
}

/** The step a courier may take from each status: take it, start driving, hand it over. */
const COURIER_STEPS: Record<string, string[]> = {
  PICKED: ['PLACED', 'PACKING'],
  IN_TRANSIT: ['PICKED'],
  DELIVERED: ['IN_TRANSIT']
};

function validPhone(phone: unknown): string {
  const text = typeof phone === 'string' ? phone.trim() : '';
  if (text && !/^\+?[0-9 ()-]{5,20}$/.test(text)) throw new StorefrontError(400, 'courier phone must be a phone number');
  return text;
}

function toCourierOrder(order: StoreOrder): CourierOrder {
  return {
    id: order.id,
    status: order.status,
    address: order.address,
    paymentMethod: order.paymentMethod,
    total: order.total,
    count: order.count,
    titles: order.items.map(line => line.title),
    destLat: order.destLat,
    destLng: order.destLng,
    createdAt: order.createdAt
  };
}

function toStoreCourier(record: CourierRecord, ongoing: number): StoreCourier {
  return {
    id: record.id,
    name: record.name,
    phone: record.phone,
    token: record.token,
    active: record.active,
    ongoing,
    createdAt: record.createdAt.toISOString()
  };
}

export class CartService {
  constructor(private readonly repository: CartRepository) {}

  private requireDevice(deviceId: string | undefined): string {
    const device = deviceId?.trim();
    if (!device) throw new StorefrontError(400, 'x-device-id header is required');
    return device;
  }

  private toLine(record: CartRecord, product: ProductRecord): CartLine {
    const unitPrice = parsePrice(product.price) ?? 0;
    return {
      id: record.id,
      itemId: record.itemId,
      title: product.titleEn,
      image: parseImages(product.images)[0] ?? '',
      size: record.size,
      quantity: record.quantity,
      unitPrice,
      price: formatPrice(unitPrice),
      lineTotal: money(unitPrice * record.quantity)
    };
  }

  /** The device's cart; lines whose item was deleted from the store are dropped. */
  public async getCart(deviceId: string | undefined): Promise<Cart> {
    const device = this.requireDevice(deviceId);
    const records = await this.repository.listLinesOfDevice(device);
    return this.build(records);
  }

  private async build(records: CartRecord[]): Promise<Cart> {
    if (records.length === 0) return summarise([]);
    const products = await this.repository.findProducts([...new Set(records.map(entry => entry.itemId))]);
    const byId = new Map(products.map(product => [product.id, product]));
    const lines: CartLine[] = [];
    const orphans: string[] = [];
    for (const record of records) {
      const product = byId.get(record.itemId);
      if (product) lines.push(this.toLine(record, product));
      else orphans.push(record.id);
    }
    await this.repository.deleteLines(orphans);
    return summarise(lines);
  }

  public async addItem(
    deviceId: string | undefined,
    itemId: unknown,
    size: unknown,
    quantity: unknown
  ): Promise<Cart> {
    const device = this.requireDevice(deviceId);
    const targetId = requiredText(itemId, 'itemId');
    const amount = quantity === undefined ? 1 : validQuantity(quantity);
    const product = await this.repository.findProduct(targetId);
    if (!product) throw new StorefrontError(404, 'Item not found');

    const sizes = await this.repository.listSizeTitles(targetId);
    let chosen = '';
    if (size !== undefined && size !== null && size !== '') {
      chosen = requiredText(size, 'size');
      if (sizes.length > 0 && !sizes.includes(chosen)) throw new StorefrontError(400, 'Unknown size for this item');
    } else if (sizes.length > 0) {
      chosen = sizes[0];
    }

    const existing = await this.repository.findLineOf(device, targetId, chosen);
    if (existing) {
      await this.repository.updateQuantity(existing.id, Math.min(MAX_QUANTITY, existing.quantity + amount));
    } else {
      await this.repository.createLine({
        id: crypto.randomUUID(),
        deviceId: device,
        itemId: targetId,
        size: chosen,
        quantity: amount
      });
    }
    return this.getCart(device);
  }

  private async ownLine(device: string, id: string): Promise<CartRecord> {
    const line = await this.repository.findLine(id);
    if (!line || line.deviceId !== device) throw new StorefrontError(404, 'Cart item not found');
    return line;
  }

  public async setQuantity(deviceId: string | undefined, id: string, quantity: unknown): Promise<Cart> {
    const device = this.requireDevice(deviceId);
    const amount = validQuantity(quantity);
    const line = await this.ownLine(device, id);
    await this.repository.updateQuantity(line.id, amount);
    return this.getCart(device);
  }

  public async removeItem(deviceId: string | undefined, id: string): Promise<Cart> {
    const device = this.requireDevice(deviceId);
    const line = await this.ownLine(device, id);
    await this.repository.deleteLine(line.id);
    return this.getCart(device);
  }

  /** Every cart line of every device, for the admin page. */
  public async listAll(): Promise<AdminCartEntry[]> {
    const records = await this.repository.listAllLines();
    if (records.length === 0) return [];
    const products = await this.repository.findProducts([...new Set(records.map(entry => entry.itemId))]);
    const titles = new Map(products.map(product => [product.id, product.titleEn]));
    return records.map(record => ({
      id: record.id,
      deviceId: record.deviceId,
      itemId: record.itemId,
      itemTitle: titles.get(record.itemId) ?? '',
      size: record.size,
      quantity: record.quantity,
      createdAt: record.createdAt.toISOString()
    }));
  }

  public async adminRemove(id: string): Promise<AdminCartEntry> {
    const entry = (await this.listAll()).find(candidate => candidate.id === id);
    if (!entry) throw new StorefrontError(404, 'Cart item not found');
    await this.repository.deleteLine(id);
    return entry;
  }

  /** Turns the whole cart of the device into an order and empties the cart. */
  public async placeOrder(
    deviceId: string | undefined,
    paymentMethod: unknown,
    address?: unknown
  ): Promise<StoreOrder> {
    const device = this.requireDevice(deviceId);
    const method = typeof paymentMethod === 'string' ? paymentMethod.trim().toLowerCase() : '';
    if (!(PAYMENT_METHODS as readonly string[]).includes(method)) {
      throw new StorefrontError(400, 'paymentMethod must be card, cash or pay');
    }
    const place = typeof address === 'string' ? address.trim().slice(0, 300) : '';
    const cart = await this.getCart(device);
    if (cart.items.length === 0) throw new StorefrontError(400, 'Your cart is empty');
    const lines: OrderLine[] = cart.items.map(line => ({
      itemId: line.itemId,
      title: line.title,
      image: line.image,
      size: line.size,
      quantity: line.quantity,
      unitPrice: line.unitPrice,
      lineTotal: line.lineTotal
    }));
    const coords = place ? await this.repository.findAddressCoords(device, place) : null;
    const order = await this.repository.createOrderAndClearCart({
      id: crypto.randomUUID(),
      deviceId: device,
      paymentMethod: method,
      address: place,
      subtotal: cart.subtotal,
      vat: cart.vat,
      shippingFee: cart.shippingFee,
      total: cart.total,
      items: JSON.stringify(lines),
      destLat: coords?.lat ?? null,
      destLng: coords?.lng ?? null
    });
    await this.repository.createNotification({ deviceId: device, kind: 'ORDER_PLACED', orderId: order.id });
    return toStoreOrder(await this.autoAssign(order));
  }

  /** Hands a new order to the active courier who carries the fewest orders (nobody if there is none). */
  private async autoAssign(order: OrderRecord): Promise<OrderRecord> {
    const couriers = (await this.repository.listCouriers()).filter(courier => courier.active);
    if (couriers.length === 0) return order;
    const load = new Map<string, number>();
    for (const busy of await this.repository.listOngoingOrdersWithCourier()) {
      load.set(busy.courierId, (load.get(busy.courierId) ?? 0) + 1);
    }
    const chosen = couriers.reduce((best, next) => ((load.get(next.id) ?? 0) < (load.get(best.id) ?? 0) ? next : best));
    const updated = await this.repository.updateOrderCourier(order.id, chosen.name, chosen.phone, chosen.id);
    await this.repository.createNotification({
      deviceId: order.deviceId,
      kind: 'COURIER_ASSIGNED',
      orderId: order.id,
      detail: chosen.name
    });
    return updated;
  }

  public async listOrders(deviceId: string | undefined): Promise<StoreOrder[]> {
    const device = this.requireDevice(deviceId);
    const couriers = new Map((await this.repository.listCouriers()).map(courier => [courier.id, courier] as const));
    const orders = (await this.repository.listOrdersOfDevice(device)).map(record =>
      toStoreOrder(record, couriers.get(record.courierId))
    );
    const itemIds = [...new Set(orders.flatMap(order => order.items.map(line => line.itemId)))];
    const ratings = await this.repository.listRatingsOfDevice(device, itemIds);
    // the device's own review of each ordered item (the app shows 4.5/5 or offers Leave Review)
    return orders.map(order => ({
      ...order,
      items: order.items.map(line => ({ ...line, rating: ratings.get(line.itemId) ?? null }))
    }));
  }

  /** The admin moves an order along: PLACED, PACKING, PICKED, IN_TRANSIT, DELIVERED (or CANCELLED). */
  public async setOrderStatus(id: string, status: unknown): Promise<StoreOrder> {
    const next = typeof status === 'string' ? status.trim().toUpperCase() : '';
    if (!(ORDER_STATUSES as readonly string[]).includes(next)) {
      throw new StorefrontError(400, `status must be one of ${ORDER_STATUSES.join(', ')}`);
    }
    const found = await this.repository.findOrder(id);
    if (!found) throw new StorefrontError(404, 'Order not found');
    const updated = await this.repository.updateOrderStatus(id, next);
    // the customer hears about every real change of step (setting the same status again is silent)
    if (found.status !== next) {
      await this.repository.createNotification({ deviceId: found.deviceId, kind: `ORDER_${next}`, orderId: id });
    }
    return toStoreOrder(updated);
  }

  /** The admin assigns the courier of an order: a name and a phone number (both may be cleared with ''). */
  public async setOrderCourier(id: string, name: unknown, phone: unknown): Promise<StoreOrder> {
    const courierName = typeof name === 'string' ? name.trim() : '';
    const courierPhone = typeof phone === 'string' ? phone.trim() : '';
    if (courierName.length > 80) throw new StorefrontError(400, 'courier name is too long');
    if (courierPhone && !/^\+?[0-9 ()-]{5,20}$/.test(courierPhone)) {
      throw new StorefrontError(400, 'courier phone must be a phone number');
    }
    const found = await this.repository.findOrder(id);
    if (!found) throw new StorefrontError(404, 'Order not found');
    const known = (await this.repository.listCouriers()).find(
      courier => courier.name.toLowerCase() === courierName.toLowerCase()
    );
    const updated = await this.repository.updateOrderCourier(id, courierName, courierPhone, known?.id ?? '');
    if (courierName && courierName !== (found.courierName ?? '')) {
      await this.repository.createNotification({
        deviceId: found.deviceId,
        kind: 'COURIER_ASSIGNED',
        orderId: id,
        detail: courierName
      });
    }
    return toStoreOrder(updated);
  }

  /** What happened to the orders of this device, newest first. */
  public async listNotifications(deviceId: string | undefined): Promise<StoreNotification[]> {
    const device = this.requireDevice(deviceId);
    return (await this.repository.listNotificationsOfDevice(device)).map(toStoreNotification);
  }

  /** Marks every notification of the device as read (the customer opened the bell). */
  public async markNotificationsRead(deviceId: string | undefined): Promise<StoreNotification[]> {
    const device = this.requireDevice(deviceId);
    await this.repository.markNotificationsRead(device);
    return this.listNotifications(device);
  }

  public async listAllOrders(): Promise<StoreOrder[]> {
    return (await this.repository.listAllOrders()).map(record => toStoreOrder(record));
  }

  /** Every courier with the number of orders they carry now. */
  public async listCouriers(): Promise<StoreCourier[]> {
    const couriers = await this.repository.listCouriers();
    const load = new Map<string, number>();
    for (const busy of await this.repository.listOngoingOrdersWithCourier()) {
      load.set(busy.courierId, (load.get(busy.courierId) ?? 0) + 1);
    }
    return couriers.map(courier => toStoreCourier(courier, load.get(courier.id) ?? 0));
  }

  public async createCourier(name: unknown, phone: unknown): Promise<StoreCourier> {
    const title = requiredText(name, 'name');
    if (title.length > 80) throw new StorefrontError(400, 'courier name is too long');
    const record = await this.repository.createCourier({
      id: crypto.randomUUID(),
      name: title,
      phone: validPhone(phone),
      token: crypto.randomBytes(16).toString('hex')
    });
    return toStoreCourier(record, 0);
  }

  public async setCourierActive(id: string, active: unknown): Promise<StoreCourier> {
    if (typeof active !== 'boolean') throw new StorefrontError(400, 'active must be true or false');
    if (!(await this.repository.findCourier(id))) throw new StorefrontError(404, 'Courier not found');
    const record = await this.repository.updateCourierActive(id, active);
    const ongoing = (await this.repository.listOngoingOrdersWithCourier(id)).length;
    return toStoreCourier(record, ongoing);
  }

  public async deleteCourier(id: string): Promise<StoreCourier> {
    const found = await this.repository.findCourier(id);
    if (!found) throw new StorefrontError(404, 'Courier not found');
    await this.repository.deleteCourier(id);
    return toStoreCourier(found, 0);
  }

  private async courierOfToken(token: string | undefined): Promise<CourierRecord> {
    const courier = token ? await this.repository.findCourierByToken(token.trim()) : null;
    if (!courier || !courier.active) throw new StorefrontError(401, 'This courier link is not valid');
    return courier;
  }

  /** The courier's own page: their name and the orders they still have to deliver. */
  public async courierOrders(token: string | undefined): Promise<{ name: string; orders: CourierOrder[] }> {
    const courier = await this.courierOfToken(token);
    const orders = await this.repository.listOngoingOrdersWithCourier(courier.id);
    return {
      name: courier.name,
      orders: orders.map(record => toCourierOrder(toStoreOrder(record)))
    };
  }

  /** The courier moves their own order forward: PICKED, then IN_TRANSIT, then DELIVERED. */
  public async courierSetStatus(token: string | undefined, id: string, status: unknown): Promise<CourierOrder> {
    const courier = await this.courierOfToken(token);
    const next = typeof status === 'string' ? status.trim().toUpperCase() : '';
    const allowedFrom = COURIER_STEPS[next];
    if (!allowedFrom) throw new StorefrontError(400, 'status must be PICKED, IN_TRANSIT or DELIVERED');
    const found = await this.repository.findOrder(id);
    if (!found || found.courierId !== courier.id) throw new StorefrontError(404, 'Order not found');
    if (!allowedFrom.includes(found.status)) throw new StorefrontError(400, `this order is ${found.status}, not ready for ${next}`);
    return toCourierOrder(await this.setOrderStatus(id, next));
  }

  /** The courier's phone reports where it is (every few seconds while it carries orders). */
  public async courierSetLocation(token: string | undefined, lat: unknown, lng: unknown): Promise<{ ok: true }> {
    const courier = await this.courierOfToken(token);
    if (typeof lat !== 'number' || typeof lng !== 'number' || !Number.isFinite(lat) || !Number.isFinite(lng)) {
      throw new StorefrontError(400, 'lat and lng must be numbers');
    }
    if (lat < -90 || lat > 90 || lng < -180 || lng > 180) throw new StorefrontError(400, 'lat or lng is out of range');
    await this.repository.updateCourierLocation(courier.id, lat, lng);
    return { ok: true };
  }
}
