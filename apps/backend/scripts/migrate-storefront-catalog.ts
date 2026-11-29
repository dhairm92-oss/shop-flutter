import fs from 'fs';
import path from 'path';
import { PrismaClient } from '@prisma/client';

export interface StorefrontJsonCategory {
  id?: string;
  name: string;
}

export interface StorefrontJsonItem {
  id: string;
  regularFitSlogan: string;
  price: string | number;
  image: string;
  category: string;
  createdAt?: string;
}

export interface StorefrontJsonFavorite {
  id: string;
  deviceId: string;
  itemId: string;
  createdAt?: string;
}

export interface StorefrontJsonReview {
  id: string;
  itemId: string;
  deviceId: string;
  authorName: string;
  rating: number;
  comment: string;
  createdAt?: string;
}

export interface StorefrontJsonData {
  categories: StorefrontJsonCategory[];
  items: StorefrontJsonItem[];
  favorites: StorefrontJsonFavorite[];
  reviews: StorefrontJsonReview[];
}

export interface CountPair {
  inserted: number;
  updated: number;
}

export interface MigrationCounts {
  categories: CountPair;
  products: CountPair;
  reviews: CountPair;
  favorites: CountPair;
}

const DIGIT_MAP: Record<string, string> = {
  '٠': '0',
  '١': '1',
  '٢': '2',
  '٣': '3',
  '٤': '4',
  '٥': '5',
  '٦': '6',
  '٧': '7',
  '٨': '8',
  '٩': '9',
  '۰': '0',
  '۱': '1',
  '۲': '2',
  '۳': '3',
  '۴': '4',
  '۵': '5',
  '۶': '6',
  '۷': '7',
  '۸': '8',
  '۹': '9'
};

export function normalizeDigits(value: string): string {
  return value.replace(/[٠-٩۰-۹]/g, character => DIGIT_MAP[character] ?? character);
}

export function parsePrice(raw: unknown, itemId: string): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return raw;
  }
  const text = normalizeDigits(String(raw ?? '')).replace(/,/g, '');
  const match = text.match(/-?\d+(?:\.\d+)?/);
  if (!match) {
    throw new Error(`Invalid price for storefront item ${itemId}: ${JSON.stringify(raw)}`);
  }
  const value = Number(match[0]);
  if (!Number.isFinite(value)) {
    throw new Error(`Invalid price for storefront item ${itemId}: ${JSON.stringify(raw)}`);
  }
  return value;
}

function stableHash(value: string): string {
  let hash = 5381;
  for (const character of value) {
    hash = ((hash << 5) + hash + (character.codePointAt(0) ?? 0)) >>> 0;
  }
  return hash.toString(36);
}

export function slugify(value: string): string {
  const base = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || `category-${stableHash(value)}`;
}

function parseDate(value?: string): Date {
  if (!value) return new Date();
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
}

function asArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

export function resolveDataFile(): string {
  return path.resolve(__dirname, '../data/storefront.json');
}

export function loadStorefrontData(file: string = resolveDataFile()): StorefrontJsonData {
  if (!fs.existsSync(file)) {
    throw new Error(`Storefront data file not found at ${file}`);
  }
  const parsed = JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, unknown>;
  const rawCategories = asArray<StorefrontJsonCategory | string>(parsed.categories);
  return {
    categories: rawCategories.map(entry =>
      typeof entry === 'string' ? { name: entry } : { id: entry.id, name: String(entry.name ?? '') }
    ),
    items: asArray<StorefrontJsonItem>(parsed.items ?? parsed.products),
    favorites: asArray<StorefrontJsonFavorite>(parsed.favorites ?? parsed.favourites),
    reviews: asArray<StorefrontJsonReview>(parsed.reviews)
  };
}

async function ensureCategory(
  prisma: PrismaClient,
  rawName: string,
  counts: CountPair
): Promise<{ id: string }> {
  const name = String(rawName ?? '').trim() || 'uncategorized';
  const slug = slugify(name);
  const existing = await prisma.category.findUnique({ where: { slug } });
  if (existing) {
    const data: { nameAr?: string; nameEn?: string } = {};
    if (!existing.nameAr) data.nameAr = name;
    if (!existing.nameEn) data.nameEn = name;
    const record =
      Object.keys(data).length > 0
        ? await prisma.category.update({ where: { id: existing.id }, data })
        : existing;
    counts.updated += 1;
    return { id: record.id };
  }
  const created = await prisma.category.create({
    data: { slug, nameAr: name, nameEn: name }
  });
  counts.inserted += 1;
  return { id: created.id };
}

export async function migrateStorefrontCatalog(
  prisma: PrismaClient,
  data: StorefrontJsonData
): Promise<MigrationCounts> {
  const counts: MigrationCounts = {
    categories: { inserted: 0, updated: 0 },
    products: { inserted: 0, updated: 0 },
    reviews: { inserted: 0, updated: 0 },
    favorites: { inserted: 0, updated: 0 }
  };

  const categoryIds = new Map<string, string>();

  for (const category of data.categories) {
    const record = await ensureCategory(prisma, category.name, counts.categories);
    categoryIds.set(category.name, record.id);
  }

  for (const item of data.items) {
    let categoryId = categoryIds.get(item.category);
    if (!categoryId) {
      const record = await ensureCategory(prisma, item.category, counts.categories);
      categoryId = record.id;
      categoryIds.set(item.category, record.id);
    }

    const price = parsePrice(item.price, item.id);
    const images = JSON.stringify(item.image ? [item.image] : []);
    const existing = await prisma.product.findUnique({ where: { id: item.id } });

    if (existing) {
      await prisma.product.update({
        where: { id: item.id },
        data: {
          categoryId,
          titleAr: item.regularFitSlogan,
          titleEn: item.regularFitSlogan,
          price,
          images
        }
      });
      counts.products.updated += 1;
    } else {
      await prisma.product.create({
        data: {
          id: item.id,
          categoryId,
          titleAr: item.regularFitSlogan,
          titleEn: item.regularFitSlogan,
          descriptionAr: '',
          descriptionEn: '',
          price,
          stock: 0,
          images,
          createdAt: parseDate(item.createdAt)
        }
      });
      counts.products.inserted += 1;
    }
  }

  for (const review of data.reviews) {
    const existing = await prisma.storeReview.findUnique({ where: { id: review.id } });
    if (existing) {
      await prisma.storeReview.update({
        where: { id: review.id },
        data: {
          itemId: review.itemId,
          deviceId: review.deviceId,
          authorName: review.authorName,
          rating: Number(review.rating),
          comment: review.comment
        }
      });
      counts.reviews.updated += 1;
    } else {
      await prisma.storeReview.create({
        data: {
          id: review.id,
          itemId: review.itemId,
          deviceId: review.deviceId,
          authorName: review.authorName,
          rating: Number(review.rating),
          comment: review.comment,
          createdAt: parseDate(review.createdAt)
        }
      });
      counts.reviews.inserted += 1;
    }
  }

  for (const favorite of data.favorites) {
    const pair = await prisma.storeFavorite.findFirst({
      where: { deviceId: favorite.deviceId, itemId: favorite.itemId }
    });
    if (pair) {
      counts.favorites.updated += 1;
      continue;
    }
    const byId = await prisma.storeFavorite.findUnique({ where: { id: favorite.id } });
    if (byId) {
      await prisma.storeFavorite.update({
        where: { id: favorite.id },
        data: { deviceId: favorite.deviceId, itemId: favorite.itemId }
      });
      counts.favorites.updated += 1;
    } else {
      await prisma.storeFavorite.create({
        data: {
          id: favorite.id,
          deviceId: favorite.deviceId,
          itemId: favorite.itemId,
          createdAt: parseDate(favorite.createdAt)
        }
      });
      counts.favorites.inserted += 1;
    }
  }

  return counts;
}

export function formatCounts(counts: MigrationCounts): string {
  return [
    `categories inserted=${counts.categories.inserted} updated=${counts.categories.updated}`,
    `products inserted=${counts.products.inserted} updated=${counts.products.updated}`,
    `reviews inserted=${counts.reviews.inserted} updated=${counts.reviews.updated}`,
    `favorites inserted=${counts.favorites.inserted} updated=${counts.favorites.updated}`
  ].join('\n');
}

async function main(): Promise<void> {
  const prisma = new PrismaClient();
  try {
    const data = loadStorefrontData();
    const counts = await migrateStorefrontCatalog(prisma, data);
    console.log('Storefront catalog migration finished');
    console.log(formatCounts(counts));
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  main().catch(error => {
    console.error('Storefront catalog migration failed:', error);
    process.exitCode = 1;
  });
}
