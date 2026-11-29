/** Shapes the mobile app reads from the storefront endpoints. */
export interface StoreItem {
  id: string;
  regularFitSlogan: string;
  price: string;
  image: string;
  imageUrl: string;
  category: string;
  createdAt: string;
}

export interface StoreCategory {
  id: string;
  name: string;
}

export interface StoreFavorite {
  id: string;
  deviceId: string;
  itemId: string;
  createdAt: string;
}

export interface StoreReview {
  id: string;
  itemId: string;
  deviceId: string;
  authorName: string;
  rating: number;
  comment: string;
  createdAt: string;
}

/** Prisma rows, described structurally so the mapper never depends on the generated client. */
export interface ProductRecord {
  id: string;
  categoryId: string;
  titleEn: string;
  price: unknown;
  images: unknown;
  createdAt: Date;
}

export interface CategoryRecord {
  id: string;
  nameAr: string;
  nameEn: string;
  slug: string;
}

export interface FavoriteRecord {
  id: string;
  deviceId: string;
  itemId: string;
  createdAt: Date;
}

export interface ReviewRecord {
  id: string;
  itemId: string;
  deviceId: string;
  authorName: string;
  rating: number;
  comment: string;
  createdAt: Date;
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

function normalizeDigits(value: string): string {
  return value.replace(/[٠-٩۰-۹]/g, character => DIGIT_MAP[character] ?? character);
}

/** Reads the first number out of a display price such as "$ 1,690"; null when there is none. */
export function parsePrice(raw: unknown): number | null {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
  if (typeof raw !== 'string') return null;
  const match = normalizeDigits(raw).replace(/,/g, '').match(/-?\d+(?:\.\d+)?/);
  if (!match) return null;
  const value = Number(match[0]);
  return Number.isFinite(value) ? value : null;
}

/** "$ 1,690" style display price the mobile cards show. */
export function formatPrice(value: number): string {
  return `$ ${value.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
}

function stableHash(value: string): string {
  let hash = 5381;
  for (const character of value) {
    hash = ((hash << 5) + hash + (character.codePointAt(0) ?? 0)) >>> 0;
  }
  return hash.toString(36);
}

/** Same slug rule as the one-time migration so renamed and migrated categories line up. */
export function slugify(value: string): string {
  const base = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || `category-${stableHash(value)}`;
}

export function parseImages(value: unknown): string[] {
  if (Array.isArray(value)) return value.filter((entry): entry is string => typeof entry === 'string');
  if (typeof value !== 'string') return [];
  try {
    return parseImages(JSON.parse(value) as unknown);
  } catch {
    return [];
  }
}

export function toStoreItem(product: ProductRecord, categoryName: string): StoreItem {
  const image = parseImages(product.images)[0] ?? '';
  return {
    id: product.id,
    regularFitSlogan: product.titleEn,
    price: formatPrice(Number(product.price)),
    image,
    imageUrl: image,
    category: categoryName,
    createdAt: product.createdAt.toISOString()
  };
}

export function toStoreCategory(category: CategoryRecord): StoreCategory {
  return { id: category.id, name: category.nameEn || category.nameAr };
}

export function toStoreFavorite(favorite: FavoriteRecord): StoreFavorite {
  return {
    id: favorite.id,
    deviceId: favorite.deviceId,
    itemId: favorite.itemId,
    createdAt: favorite.createdAt.toISOString()
  };
}

export function toStoreReview(review: ReviewRecord): StoreReview {
  return {
    id: review.id,
    itemId: review.itemId,
    deviceId: review.deviceId,
    authorName: review.authorName,
    rating: review.rating,
    comment: review.comment,
    createdAt: review.createdAt.toISOString()
  };
}
