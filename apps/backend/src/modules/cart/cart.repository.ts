import { PrismaClient } from '@prisma/client';
import type { ProductRecord } from '../storefront/storefront.mapper';

export interface CartRecord {
  id: string;
  deviceId: string;
  itemId: string;
  size: string;
  quantity: number;
  createdAt: Date;
}

export interface NewCartLine {
  id: string;
  deviceId: string;
  itemId: string;
  size: string;
  quantity: number;
}

export interface OrderRecord {
  id: string;
  deviceId: string;
  paymentMethod: string;
  address: string;
  subtotal: number;
  vat: number;
  shippingFee: number;
  total: number;
  status: string;
  items: string;
  courierName: string;
  courierPhone: string;
  courierId: string;
  destLat: number | null;
  destLng: number | null;
  createdAt: Date;
}

export interface NotificationRecord {
  id: string;
  deviceId: string;
  kind: string;
  orderId: string;
  detail: string;
  read: boolean;
  createdAt: Date;
}

export interface NewNotification {
  deviceId: string;
  kind: string;
  orderId?: string;
  detail?: string;
}

export interface CourierRecord {
  id: string;
  name: string;
  phone: string;
  token: string;
  active: boolean;
  lat: number | null;
  lng: number | null;
  locatedAt: Date | null;
  createdAt: Date;
}

/** Orders that are still on their way to the customer. */
export const ONGOING_STATUSES = ['PLACED', 'PACKING', 'PICKED', 'IN_TRANSIT'];

export interface NewOrder {
  id: string;
  deviceId: string;
  paymentMethod: string;
  address: string;
  subtotal: number;
  vat: number;
  shippingFee: number;
  total: number;
  items: string;
  destLat?: number | null;
  destLng?: number | null;
}

const DEFAULT_DATABASE_URL = 'file:./dev.db';

let sharedClient: PrismaClient | undefined;

/** Created on first query so importing the module (or building the app) never opens the database. */
function defaultClient(): PrismaClient {
  if (!sharedClient) {
    sharedClient = new PrismaClient({
      datasources: { db: { url: process.env.DATABASE_URL || DEFAULT_DATABASE_URL } }
    });
  }
  return sharedClient;
}

/** Prisma access for the store cart: StoreCartItem, plus read-only lookups of products and sizes. */
export class CartRepository {
  constructor(private readonly injected?: PrismaClient) {}

  private get client(): PrismaClient {
    return this.injected ?? defaultClient();
  }

  public listLinesOfDevice(deviceId: string): Promise<CartRecord[]> {
    return this.client.storeCartItem.findMany({ where: { deviceId }, orderBy: { createdAt: 'asc' } });
  }

  public listAllLines(): Promise<CartRecord[]> {
    return this.client.storeCartItem.findMany({ orderBy: { createdAt: 'asc' } });
  }

  public findLine(id: string): Promise<CartRecord | null> {
    return this.client.storeCartItem.findUnique({ where: { id } });
  }

  public findLineOf(deviceId: string, itemId: string, size: string): Promise<CartRecord | null> {
    return this.client.storeCartItem.findFirst({ where: { deviceId, itemId, size } });
  }

  public createLine(input: NewCartLine): Promise<CartRecord> {
    return this.client.storeCartItem.create({ data: { ...input, createdAt: new Date() } });
  }

  public updateQuantity(id: string, quantity: number): Promise<CartRecord> {
    return this.client.storeCartItem.update({ where: { id }, data: { quantity } });
  }

  public async deleteLine(id: string): Promise<void> {
    await this.client.storeCartItem.delete({ where: { id } });
  }

  public async deleteLines(ids: string[]): Promise<void> {
    if (ids.length === 0) return;
    await this.client.storeCartItem.deleteMany({ where: { id: { in: ids } } });
  }

  public findProduct(id: string): Promise<ProductRecord | null> {
    return this.client.product.findUnique({ where: { id } });
  }

  public findProducts(ids: string[]): Promise<ProductRecord[]> {
    return this.client.product.findMany({ where: { id: { in: ids } } });
  }

  /** The size titles of an item in display order. */
  public async listSizeTitles(itemId: string): Promise<string[]> {
    const sizes = await this.client.storeItemSize.findMany({
      where: { itemId },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }]
    });
    return sizes.map(size => size.title);
  }

  /** Saves the order and empties the cart of the device in one step. */
  public async createOrderAndClearCart(input: NewOrder): Promise<OrderRecord> {
    const [order] = await this.client.$transaction([
      this.client.storeOrder.create({ data: { ...input, status: 'PLACED', createdAt: new Date() } }),
      this.client.storeCartItem.deleteMany({ where: { deviceId: input.deviceId } })
    ]);
    return order;
  }

  public listOrdersOfDevice(deviceId: string): Promise<OrderRecord[]> {
    return this.client.storeOrder.findMany({ where: { deviceId }, orderBy: { createdAt: 'desc' } });
  }

  public findOrder(id: string): Promise<OrderRecord | null> {
    return this.client.storeOrder.findUnique({ where: { id } });
  }

  public updateOrderStatus(id: string, status: string): Promise<OrderRecord> {
    return this.client.storeOrder.update({ where: { id }, data: { status } });
  }

  public updateOrderCourier(
    id: string,
    courierName: string,
    courierPhone: string,
    courierId = ''
  ): Promise<OrderRecord> {
    return this.client.storeOrder.update({ where: { id }, data: { courierName, courierPhone, courierId } });
  }

  /** Where the customer's saved address (the same text) is on the map, when the address has a pin. */
  public async findAddressCoords(deviceId: string, fullAddress: string): Promise<{ lat: number; lng: number } | null> {
    const found = await this.client.storeAddress.findFirst({
      where: { deviceId, fullAddress, latitude: { not: null }, longitude: { not: null } },
      orderBy: { createdAt: 'desc' }
    });
    if (!found || found.latitude === null || found.longitude === null) return null;
    return { lat: found.latitude, lng: found.longitude };
  }

  public updateCourierLocation(id: string, lat: number, lng: number): Promise<CourierRecord> {
    return this.client.storeCourier.update({ where: { id }, data: { lat, lng, locatedAt: new Date() } });
  }

  public listCouriers(): Promise<CourierRecord[]> {
    return this.client.storeCourier.findMany({ orderBy: { createdAt: 'asc' } });
  }

  public findCourier(id: string): Promise<CourierRecord | null> {
    return this.client.storeCourier.findUnique({ where: { id } });
  }

  public findCourierByToken(token: string): Promise<CourierRecord | null> {
    return this.client.storeCourier.findUnique({ where: { token } });
  }

  public createCourier(input: { id: string; name: string; phone: string; token: string }): Promise<CourierRecord> {
    return this.client.storeCourier.create({ data: input });
  }

  public updateCourierActive(id: string, active: boolean): Promise<CourierRecord> {
    return this.client.storeCourier.update({ where: { id }, data: { active } });
  }

  public async deleteCourier(id: string): Promise<void> {
    await this.client.storeCourier.delete({ where: { id } });
  }

  /** Orders handed to a courier that are not finished yet (all couriers when courierId is omitted). */
  public listOngoingOrdersWithCourier(courierId?: string): Promise<OrderRecord[]> {
    return this.client.storeOrder.findMany({
      where: { courierId: courierId ?? { not: '' }, status: { in: ONGOING_STATUSES } },
      orderBy: { createdAt: 'asc' }
    });
  }

  public createNotification(input: NewNotification): Promise<NotificationRecord> {
    return this.client.storeNotification.create({
      data: { deviceId: input.deviceId, kind: input.kind, orderId: input.orderId ?? '', detail: input.detail ?? '' }
    });
  }

  /** The newest notifications of a device first (at most 100). */
  public listNotificationsOfDevice(deviceId: string): Promise<NotificationRecord[]> {
    return this.client.storeNotification.findMany({
      where: { deviceId },
      orderBy: { createdAt: 'desc' },
      take: 100
    });
  }

  public async markNotificationsRead(deviceId: string): Promise<void> {
    await this.client.storeNotification.updateMany({ where: { deviceId, read: false }, data: { read: true } });
  }

  /** The rating this device gave each of the items (its latest review of the item wins). */
  public async listRatingsOfDevice(deviceId: string, itemIds: string[]): Promise<Map<string, number>> {
    const ratings = new Map<string, number>();
    if (itemIds.length === 0) return ratings;
    const reviews = await this.client.storeReview.findMany({
      where: { deviceId, itemId: { in: itemIds } },
      orderBy: { createdAt: 'asc' }
    });
    for (const review of reviews) ratings.set(review.itemId, review.rating);
    return ratings;
  }

  public listAllOrders(): Promise<OrderRecord[]> {
    return this.client.storeOrder.findMany({ orderBy: { createdAt: 'desc' } });
  }
}
