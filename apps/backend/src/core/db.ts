import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { PrismaClient } from '@prisma/client';

export type UserRole = 'CUSTOMER' | 'ADMIN';

export type OrderStatus = 'PENDING' | 'PROCESSING' | 'SHIPPED' | 'DELIVERED' | 'CANCELLED';

export interface User {
  id: string;
  email: string;
  passwordHash: string;
  name: string;
  role: UserRole;
  createdAt: Date;
  updatedAt: Date;
}

export interface Category {
  id: string;
  nameAr: string;
  nameEn: string;
  slug: string;
  createdAt: Date;
}

export interface Product {
  id: string;
  categoryId: string;
  titleAr: string;
  titleEn: string;
  descriptionAr: string;
  descriptionEn: string;
  price: number;
  stock: number;
  images: string[];
  createdAt: Date;
}

export interface CartItem {
  id: string;
  userId: string;
  productId: string;
  quantity: number;
  size: string;
  color: string;
  createdAt: Date;
}

export interface Favorite {
  id: string;
  userId: string;
  productId: string;
  createdAt: Date;
}

export interface Order {
  id: string;
  userId: string;
  totalAmount: number;
  status: OrderStatus;
  addressId: string;
  paymentStatus: string;
  createdAt: Date;
}

export interface OrderItem {
  id: string;
  orderId: string;
  productId: string;
  quantity: number;
  unitPrice: number;
  size: string;
  color: string;
}

export interface Address {
  id: string;
  userId: string;
  title: string;
  city: string;
  street: string;
  phone: string;
  isDefault: boolean;
}

export interface Review {
  id: string;
  userId: string;
  productId: string;
  rating: number;
  comment: string;
  createdAt: Date;
}

export interface Notification {
  id: string;
  userId: string;
  titleAr: string;
  titleEn: string;
  bodyAr: string;
  bodyEn: string;
  isRead: boolean;
  createdAt: Date;
}

export interface PasswordResetCode {
  id: string;
  email: string;
  codeHash: string;
  attempts: number;
  expiresAt: Date;
  lastSentAt: Date;
  createdAt: Date;
}

export interface LegalPolicy {
  id: string;
  slug: string;
  title: string;
  content: string;
  updatedAt: Date;
}

export interface PasswordResetToken {
  id: string;
  email: string;
  tokenHash: string;
  expiresAt: Date;
  usedAt: Date | null;
  createdAt: Date;
}

export interface FilterOperators {
  equals?: unknown;
  contains?: string;
  in?: unknown[];
  gte?: number | Date;
  lte?: number | Date;
  gt?: number | Date;
  lt?: number | Date;
  not?: unknown;
}

export type WhereCondition<T> = {
  [K in keyof T]?: T[K] | FilterOperators;
} & {
  OR?: WhereCondition<T>[];
  AND?: WhereCondition<T>[];
  [key: string]: unknown;
};

export interface FindManyArgs<T> {
  where?: WhereCondition<T>;
  orderBy?: Partial<Record<keyof T, 'asc' | 'desc'>>;
  skip?: number;
  take?: number;
}

export interface FindFirstArgs<T> {
  where?: WhereCondition<T>;
  orderBy?: Partial<Record<keyof T, 'asc' | 'desc'>>;
}

export interface FindUniqueArgs<T> {
  where: { id?: string; email?: string; slug?: string; [key: string]: unknown };
}

export interface CreateArgs<T> {
  data: Omit<T, 'id'> & { id?: string };
}

export interface UpdateArgs<T> {
  where: { id?: string; [key: string]: unknown };
  data: Partial<T>;
}

export interface DeleteArgs<T> {
  where: { id?: string; [key: string]: unknown };
}

type Row = Record<string, unknown>;

interface Delegate {
  findMany(args: Row): Promise<Row[]>;
  findFirst(args: Row): Promise<Row | null>;
  create(args: Row): Promise<Row>;
  update(args: Row): Promise<Row>;
  updateMany(args: Row): Promise<{ count: number }>;
  delete(args: Row): Promise<Row>;
  deleteMany(args: Row): Promise<{ count: number }>;
  count(args: Row): Promise<number>;
}

interface Codec {
  toRow(data: Row): Row;
  fromRow(row: Row): Row;
}

const identityCodec: Codec = {
  toRow: data => data,
  fromRow: row => row
};

function parseImages(value: unknown): string[] {
  if (Array.isArray(value)) return value as string[];
  if (typeof value !== 'string') return [];
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? (parsed as string[]) : [];
  } catch {
    return [];
  }
}

const productCodec: Codec = {
  toRow: data => (Array.isArray(data.images) ? { ...data, images: JSON.stringify(data.images) } : data),
  fromRow: row => ({ ...row, images: parseImages(row.images) })
};

const TEST_TEMPLATE_DB = path.resolve(__dirname, '../../prisma/test.db');
const DEFAULT_DATABASE_URL = 'file:./dev.db';

function isTestRun(): boolean {
  return process.env.NODE_ENV === 'test' || process.env.JEST_WORKER_ID !== undefined;
}

function removeQuietly(file: string): void {
  for (const candidate of [file, `${file}-journal`]) {
    try {
      fs.rmSync(candidate, { force: true });
    } catch {
      /* the temporary database is removed by the OS temp cleanup later */
    }
  }
}

/** Gives every test file its own copy of the migrated template database. */
function createIsolatedTestDatabaseUrl(): string {
  if (!fs.existsSync(TEST_TEMPLATE_DB)) {
    throw new Error(`Test database template not found at ${TEST_TEMPLATE_DB}; run "npm test" so the schema is pushed first`);
  }
  const worker = process.env.JEST_WORKER_ID ?? '0';
  const file = path.join(os.tmpdir(), `fashion-store-${process.pid}-${worker}-${crypto.randomUUID()}.db`);
  fs.copyFileSync(TEST_TEMPLATE_DB, file);
  process.once('exit', () => removeQuietly(file));
  return `file:${file.replace(/\\/g, '/')}`;
}

function resolveDatabaseUrl(): string {
  if (isTestRun()) return createIsolatedTestDatabaseUrl();
  return process.env.DATABASE_URL || DEFAULT_DATABASE_URL;
}

function buildOrderBy(orderBy?: Partial<Record<string, 'asc' | 'desc'>>): Row[] | undefined {
  if (!orderBy) return undefined;
  const clauses = Object.entries(orderBy)
    .filter(([, direction]) => direction === 'asc' || direction === 'desc')
    .map(([key, direction]) => ({ [key]: direction }));
  return clauses.length > 0 ? clauses : undefined;
}

function cleanQuery(query: Row): Row {
  const result: Row = {};
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined) result[key] = value;
  }
  return result;
}

export class Collection<T extends { id: string }> {
  constructor(
    private readonly delegate: Delegate,
    private readonly ready: () => Promise<void>,
    private readonly codec: Codec = identityCodec
  ) {}

  private hydrate(row: Row): T {
    return this.codec.fromRow(row) as unknown as T;
  }

  public async findMany(args?: FindManyArgs<T>): Promise<T[]> {
    await this.ready();
    const query: Row = {
      where: args?.where,
      orderBy: buildOrderBy(args?.orderBy as Partial<Record<string, 'asc' | 'desc'>> | undefined)
    };
    if (typeof args?.skip === 'number' && args.skip > 0) query.skip = args.skip;
    if (typeof args?.take === 'number' && args.take >= 0) query.take = args.take;
    const rows = await this.delegate.findMany(cleanQuery(query));
    return rows.map(row => this.hydrate(row));
  }

  public async findFirst(args?: FindFirstArgs<T>): Promise<T | null> {
    await this.ready();
    const row = await this.delegate.findFirst(
      cleanQuery({
        where: args?.where,
        orderBy: buildOrderBy(args?.orderBy as Partial<Record<string, 'asc' | 'desc'>> | undefined)
      })
    );
    return row ? this.hydrate(row) : null;
  }

  public async findUnique(args: FindUniqueArgs<T>): Promise<T | null> {
    return this.findFirst({ where: args.where as WhereCondition<T> });
  }

  public async create(args: CreateArgs<T>): Promise<T> {
    await this.ready();
    const data = this.codec.toRow({ ...(args.data as Row) });
    if (!data.id) delete data.id;
    const row = await this.delegate.create({ data });
    return this.hydrate(row);
  }

  public async createMany(args: { data: (Omit<T, 'id'> & { id?: string })[] }): Promise<{ count: number }> {
    let count = 0;
    for (const entry of args.data) {
      await this.create({ data: entry });
      count++;
    }
    return { count };
  }

  public async update(args: UpdateArgs<T>): Promise<T> {
    const existing = await this.findFirst({ where: args.where as WhereCondition<T> });
    if (!existing) {
      throw new Error('Record to update not found');
    }
    const data = this.codec.toRow({ ...(args.data as Row) });
    delete data.id;
    const row = await this.delegate.update({ where: { id: existing.id }, data });
    return this.hydrate(row);
  }

  public async updateMany(args: { where?: WhereCondition<T>; data: Partial<T> }): Promise<{ count: number }> {
    await this.ready();
    const data = this.codec.toRow({ ...(args.data as Row) });
    delete data.id;
    return this.delegate.updateMany(cleanQuery({ where: args.where, data }));
  }

  public async delete(args: DeleteArgs<T>): Promise<T> {
    const existing = await this.findFirst({ where: args.where as WhereCondition<T> });
    if (!existing) {
      throw new Error('Record to delete not found');
    }
    await this.delegate.delete({ where: { id: existing.id } });
    return existing;
  }

  public async deleteMany(args?: { where?: WhereCondition<T> }): Promise<{ count: number }> {
    await this.ready();
    return this.delegate.deleteMany(cleanQuery({ where: args?.where }));
  }

  public async count(args?: { where?: WhereCondition<T> }): Promise<number> {
    await this.ready();
    return this.delegate.count(cleanQuery({ where: args?.where }));
  }
}

export class DatabaseClient {
  private readonly client: PrismaClient;
  private pendingWipe: Promise<void> = Promise.resolve();
  private connected: boolean = false;

  public user: Collection<User>;
  public category: Collection<Category>;
  public product: Collection<Product>;
  public cartItem: Collection<CartItem>;
  public favorite: Collection<Favorite>;
  public order: Collection<Order>;
  public orderItem: Collection<OrderItem>;
  public address: Collection<Address>;
  public review: Collection<Review>;
  public notification: Collection<Notification>;
  public passwordResetCode: Collection<PasswordResetCode>;
  public passwordResetToken: Collection<PasswordResetToken>;
  /** Legal pages are site content, not test fixtures: clearAll() leaves them in place. */
  public legalPolicy: Collection<LegalPolicy>;

  constructor(databaseUrl: string) {
    this.client = new PrismaClient({ datasourceUrl: databaseUrl });
    const ready = (): Promise<void> => this.pendingWipe;
    const make = <M extends { id: string }>(delegate: unknown, codec?: Codec): Collection<M> =>
      new Collection<M>(delegate as Delegate, ready, codec);

    this.user = make<User>(this.client.user);
    this.category = make<Category>(this.client.category);
    this.product = make<Product>(this.client.product, productCodec);
    this.cartItem = make<CartItem>(this.client.cartItem);
    this.favorite = make<Favorite>(this.client.favorite);
    this.order = make<Order>(this.client.order);
    this.orderItem = make<OrderItem>(this.client.orderItem);
    this.address = make<Address>(this.client.address);
    this.review = make<Review>(this.client.review);
    this.notification = make<Notification>(this.client.notification);
    this.passwordResetCode = make<PasswordResetCode>(this.client.passwordResetCode);
    this.passwordResetToken = make<PasswordResetToken>(this.client.passwordResetToken);
    this.legalPolicy = make<LegalPolicy>(this.client.legalPolicy);
  }

  public async $connect(): Promise<void> {
    await this.client.$connect();
    this.connected = true;
  }

  public async $disconnect(): Promise<void> {
    await this.pendingWipe;
    await this.client.$disconnect();
    this.connected = false;
  }

  public isConnected(): boolean {
    return this.connected;
  }

  /**
   * Schedules deletion of every row. Every collection operation waits for the
   * scheduled wipe, so callers do not need to await this method.
   */
  public clearAll(): void {
    this.pendingWipe = this.pendingWipe.then(() => this.wipe());
  }

  private async wipe(): Promise<void> {
    await this.client.$transaction([
      this.client.passwordResetToken.deleteMany(),
      this.client.passwordResetCode.deleteMany(),
      this.client.notification.deleteMany(),
      this.client.review.deleteMany(),
      this.client.address.deleteMany(),
      this.client.orderItem.deleteMany(),
      this.client.order.deleteMany(),
      this.client.favorite.deleteMany(),
      this.client.cartItem.deleteMany(),
      this.client.product.deleteMany(),
      this.client.category.deleteMany(),
      this.client.user.deleteMany()
    ]);
  }
}

export const db = new DatabaseClient(resolveDatabaseUrl());
export const prisma = db;

export async function checkDatabaseConnection(): Promise<boolean> {
  await db.$connect();
  return db.isConnected();
}

export function resetDb(): void {
  db.clearAll();
}
