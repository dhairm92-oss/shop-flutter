import crypto from 'crypto';
import { PrismaClient } from '@prisma/client';
import type { CategoryRecord, FavoriteRecord, ProductRecord, ReviewRecord } from './storefront.mapper';

export type {
  StoreCategory,
  StoreFavorite,
  StoreItem,
  StoreReview,
  CategoryRecord,
  FavoriteRecord,
  ProductRecord,
  ReviewRecord
} from './storefront.mapper';

/** Pictures copied from the Figma export into apps/backend/public/images and served from /images. */
export const HOMEPAGE_IMAGES: readonly string[] = [
  '/images/homepage-image-1.png',
  '/images/homepage-image-2.png',
  '/images/homepage-image-3.png',
  '/images/homepage-image-4.png',
  '/images/homepage-image-5.png',
  '/images/homepage-image-6.png',
  '/images/homepage-image-527126.png',
  '/images/homepage-image-575f22.png',
  '/images/homepage-image-f46cfb.png',
  '/images/homepage-image-f6225b.png',
  '/images/homepage-image-f62dfb.png',
  '/images/homepage-image-fc2fc4.png'
];

const PRODUCT_IMAGE_PATTERN = /^\/images\/[A-Za-z0-9._-]+$/;
const DEFAULT_DATABASE_URL = 'file:./dev.db';

export function isValidProductImage(value: unknown): value is string {
  return typeof value === 'string' && PRODUCT_IMAGE_PATTERN.test(value);
}

export interface NewProduct {
  id: string;
  categoryId: string;
  title: string;
  price: number;
  images: string[];
}

export interface ProductPatch {
  categoryId?: string;
  title?: string;
  price?: number;
  images?: string[];
}

export interface NewCategory {
  id: string;
  nameAr: string;
  nameEn: string;
  slug: string;
}

export interface CategoryPatch {
  nameAr: string;
  nameEn: string;
  slug: string;
}

export interface NewFavorite {
  id: string;
  deviceId: string;
  itemId: string;
}

export interface NewReview {
  id: string;
  itemId: string;
  deviceId: string;
  authorName: string;
  rating: number;
  comment: string;
}

/** Sizes every storefront item starts with, in display order. */
export const DEFAULT_ITEM_SIZES: readonly string[] = ['S', 'M', 'L'];

export interface SizeRecord {
  id: string;
  itemId: string;
  title: string;
  sortOrder: number;
  createdAt: Date;
}

export interface NewSize {
  id: string;
  itemId: string;
  title: string;
  sortOrder: number;
}

export interface SizePatch {
  title?: string;
  sortOrder?: number;
}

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

/** Prisma access for the storefront: Product, Category, StoreReview, StoreFavorite and StoreItemSize only. */
export class StorefrontRepository {
  constructor(private readonly injected?: PrismaClient) {}

  private get client(): PrismaClient {
    return this.injected ?? defaultClient();
  }

  public listProducts(): Promise<ProductRecord[]> {
    return this.client.product.findMany({ orderBy: { createdAt: 'asc' } });
  }

  public findProduct(id: string): Promise<ProductRecord | null> {
    return this.client.product.findUnique({ where: { id } });
  }

  public findProducts(ids: string[]): Promise<ProductRecord[]> {
    return this.client.product.findMany({ where: { id: { in: ids } }, orderBy: { createdAt: 'asc' } });
  }

  public createProduct(input: NewProduct): Promise<ProductRecord> {
    return this.client.product.create({
      data: {
        id: input.id,
        categoryId: input.categoryId,
        titleAr: input.title,
        titleEn: input.title,
        descriptionAr: '',
        descriptionEn: '',
        price: input.price,
        stock: 0,
        images: JSON.stringify(input.images),
        createdAt: new Date()
      }
    });
  }

  public updateProduct(id: string, patch: ProductPatch): Promise<ProductRecord> {
    const data: Record<string, unknown> = {};
    if (patch.categoryId !== undefined) data.categoryId = patch.categoryId;
    if (patch.title !== undefined) data.titleEn = patch.title;
    if (patch.price !== undefined) data.price = patch.price;
    if (patch.images !== undefined) data.images = JSON.stringify(patch.images);
    return this.client.product.update({ where: { id }, data });
  }

  /** Removes the product together with the favourites, reviews and sizes that point at it. */
  public async deleteProduct(id: string): Promise<void> {
    await this.client.$transaction([
      this.client.storeItemSize.deleteMany({ where: { itemId: id } }),
      this.client.storeFavorite.deleteMany({ where: { itemId: id } }),
      this.client.storeReview.deleteMany({ where: { itemId: id } }),
      this.client.product.delete({ where: { id } })
    ]);
  }

  public countProductsInCategory(categoryId: string): Promise<number> {
    return this.client.product.count({ where: { categoryId } });
  }

  public listCategories(): Promise<CategoryRecord[]> {
    return this.client.category.findMany({ orderBy: { createdAt: 'asc' } });
  }

  public findCategory(id: string): Promise<CategoryRecord | null> {
    return this.client.category.findUnique({ where: { id } });
  }

  public createCategory(input: NewCategory): Promise<CategoryRecord> {
    return this.client.category.create({ data: { ...input, createdAt: new Date() } });
  }

  public updateCategory(id: string, patch: CategoryPatch): Promise<CategoryRecord> {
    return this.client.category.update({ where: { id }, data: patch });
  }

  public async deleteCategory(id: string): Promise<void> {
    await this.client.category.delete({ where: { id } });
  }

  public listFavoritesOfDevice(deviceId: string): Promise<FavoriteRecord[]> {
    return this.client.storeFavorite.findMany({ where: { deviceId }, orderBy: { createdAt: 'asc' } });
  }

  public listAllFavorites(): Promise<FavoriteRecord[]> {
    return this.client.storeFavorite.findMany({ orderBy: { createdAt: 'asc' } });
  }

  public findFavorite(deviceId: string, itemId: string): Promise<FavoriteRecord | null> {
    return this.client.storeFavorite.findFirst({ where: { deviceId, itemId } });
  }

  public createFavorite(input: NewFavorite): Promise<FavoriteRecord> {
    return this.client.storeFavorite.create({ data: { ...input, createdAt: new Date() } });
  }

  public async deleteFavorite(id: string): Promise<void> {
    await this.client.storeFavorite.delete({ where: { id } });
  }

  public listReviews(itemId: string): Promise<ReviewRecord[]> {
    return this.client.storeReview.findMany({ where: { itemId } });
  }

  public createReview(input: NewReview): Promise<ReviewRecord> {
    return this.client.storeReview.create({ data: { ...input, createdAt: new Date() } });
  }

  public listSizes(itemId: string): Promise<SizeRecord[]> {
    return this.client.storeItemSize.findMany({
      where: { itemId },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }]
    });
  }

  public listAllSizes(): Promise<SizeRecord[]> {
    return this.client.storeItemSize.findMany({
      orderBy: [{ itemId: 'asc' }, { sortOrder: 'asc' }, { createdAt: 'asc' }]
    });
  }

  public findSize(id: string): Promise<SizeRecord | null> {
    return this.client.storeItemSize.findUnique({ where: { id } });
  }

  public findSizeByTitle(itemId: string, title: string): Promise<SizeRecord | null> {
    return this.client.storeItemSize.findFirst({ where: { itemId, title } });
  }

  public createSize(input: NewSize): Promise<SizeRecord> {
    return this.client.storeItemSize.create({ data: { ...input, createdAt: new Date() } });
  }

  public updateSize(id: string, patch: SizePatch): Promise<SizeRecord> {
    const data: Record<string, unknown> = {};
    if (patch.title !== undefined) data.title = patch.title;
    if (patch.sortOrder !== undefined) data.sortOrder = patch.sortOrder;
    return this.client.storeItemSize.update({ where: { id }, data });
  }

  public async deleteSize(id: string): Promise<void> {
    await this.client.storeItemSize.delete({ where: { id } });
  }

  /** Gives the item the default S/M/L sizes, skipping any title it already has. */
  public async seedSizes(itemId: string, titles: readonly string[] = DEFAULT_ITEM_SIZES): Promise<void> {
    const existing = new Set((await this.listSizes(itemId)).map(size => size.title));
    const missing = titles
      .map((title, index) => ({ title, sortOrder: index }))
      .filter(entry => !existing.has(entry.title));
    for (const entry of missing) {
      await this.createSize({ id: crypto.randomUUID(), itemId, title: entry.title, sortOrder: entry.sortOrder });
    }
  }

  /** Seeds S/M/L for every item that has no sizes yet; returns how many items were seeded. */
  public async seedMissingSizes(titles: readonly string[] = DEFAULT_ITEM_SIZES): Promise<number> {
    const products = await this.client.product.findMany({ select: { id: true } });
    const sized = new Set(
      (await this.client.storeItemSize.findMany({ select: { itemId: true }, distinct: ['itemId'] })).map(
        entry => entry.itemId
      )
    );
    let seeded = 0;
    for (const product of products) {
      if (sized.has(product.id)) continue;
      await this.seedSizes(product.id, titles);
      seeded += 1;
    }
    return seeded;
  }
}
