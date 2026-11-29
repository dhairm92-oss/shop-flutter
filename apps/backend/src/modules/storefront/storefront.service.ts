import { sameKind } from '../websearch/websearch.categories';
import crypto from 'crypto';
import { SizeRecord, StorefrontRepository } from './storefront.repository';
import {
  CategoryRecord,
  ProductRecord,
  StoreCategory,
  StoreFavorite,
  StoreItem,
  StoreReview,
  parseImages,
  parsePrice,
  slugify,
  toStoreCategory,
  toStoreFavorite,
  toStoreItem,
  toStoreReview
} from './storefront.mapper';

const ERROR_CODES: Record<number, string> = {
  400: 'VALIDATION',
  401: 'UNAUTHORIZED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT'
};

export class StorefrontError extends Error {
  constructor(
    public readonly status: number,
    message: string
  ) {
    super(message);
    this.name = 'StorefrontError';
  }

  /** Machine-readable code for the status, e.g. 404 -> NOT_FOUND. */
  public get code(): string {
    return ERROR_CODES[this.status] ?? 'ERROR';
  }
}

export interface StoreSize {
  id: string;
  itemId: string;
  title: string;
  sortOrder: number;
}

export interface AdminStoreSize extends StoreSize {
  itemTitle: string;
}

export interface SizeInput {
  title?: unknown;
  sortOrder?: unknown;
}

export const MAX_SIZE_TITLE_LENGTH = 20;

export function toStoreSize(record: SizeRecord): StoreSize {
  return { id: record.id, itemId: record.itemId, title: record.title, sortOrder: record.sortOrder };
}

export interface ItemFilter {
  q?: string;
  category?: string;
}

export interface ItemInput {
  regularFitSlogan?: unknown;
  price?: unknown;
  image?: unknown;
  imageUrl?: unknown;
  category?: unknown;
}

export interface ReviewInput {
  rating?: unknown;
  comment?: unknown;
}

export interface ReviewBreakdown {
  5: number;
  4: number;
  3: number;
  2: number;
  1: number;
}

export interface ReviewSummary {
  reviews: StoreReview[];
  count: number;
  average: number;
  breakdown: ReviewBreakdown;
}

export interface ToggleResult {
  favorited: boolean;
  itemId: string;
}

export const MAX_REVIEW_COMMENT_LENGTH = 500;

export function isLocalAddress(ip: string | undefined | null): boolean {
  if (!ip) return false;
  const address = ip.startsWith('::ffff:') ? ip.slice(7) : ip;
  return address === '::1' || address === '127.0.0.1' || address.startsWith('127.');
}

function digest(value: string): Buffer {
  return crypto.createHash('sha256').update(value).digest();
}

/** True when the admin token matches ADMIN_TOKEN; without a configured token only local callers pass. */
export function isAdminAllowed(
  providedToken: string | undefined,
  configuredToken: string | undefined,
  ip: string | undefined | null
): boolean {
  if (!configuredToken) return isLocalAddress(ip);
  if (!providedToken) return false;
  return crypto.timingSafeEqual(digest(providedToken), digest(configuredToken));
}

function requiredText(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new StorefrontError(400, `${field} is required`);
  }
  return value.trim();
}

function optionalText(value: unknown, field: string): string | undefined {
  return value === undefined ? undefined : requiredText(value, field);
}

function inputImage(input: ItemInput): unknown {
  return input.imageUrl ?? input.image;
}

function validPrice(value: unknown): number {
  const price = typeof value === 'number' ? parsePrice(value) : parsePrice(requiredText(value, 'price'));
  if (price === null || price <= 0) {
    throw new StorefrontError(400, 'price must be a positive number');
  }
  return price;
}

function optionalPrice(value: unknown): number | undefined {
  return value === undefined ? undefined : validPrice(value);
}

function validRating(value: unknown): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > 5) {
    throw new StorefrontError(400, 'rating must be an integer from 1 to 5');
  }
  return value;
}

function validComment(value: unknown): string {
  const comment = requiredText(value, 'comment');
  if (comment.length > MAX_REVIEW_COMMENT_LENGTH) {
    throw new StorefrontError(400, `comment must be at most ${MAX_REVIEW_COMMENT_LENGTH} characters`);
  }
  return comment;
}

function validSizeTitle(value: unknown): string {
  const title = requiredText(value, 'title');
  if (title.length > MAX_SIZE_TITLE_LENGTH) {
    throw new StorefrontError(400, `title must be at most ${MAX_SIZE_TITLE_LENGTH} characters`);
  }
  return title;
}

function optionalSortOrder(value: unknown): number | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
    throw new StorefrontError(400, 'sortOrder must be a whole number of 0 or more');
  }
  return value;
}

function newestFirst(reviews: StoreReview[]): StoreReview[] {
  return reviews
    .slice()
    .reverse()
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0));
}

export function summariseReviews(reviews: StoreReview[]): ReviewSummary {
  const breakdown: ReviewBreakdown = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  let total = 0;
  for (const review of reviews) {
    breakdown[review.rating as keyof ReviewBreakdown] += 1;
    total += review.rating;
  }
  const average = reviews.length === 0 ? 0 : Math.round((total / reviews.length) * 10) / 10;
  return { reviews: newestFirst(reviews), count: reviews.length, average, breakdown };
}

function hasName(category: CategoryRecord, name: string): boolean {
  const wanted = name.toLowerCase();
  return category.nameEn.toLowerCase() === wanted || category.nameAr.toLowerCase() === wanted;
}

function isForeignKeyError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { code?: unknown }).code === 'P2003';
}

export class StorefrontService {
  private sizesSeeded: Promise<void> | null = null;

  constructor(private readonly repository: StorefrontRepository = new StorefrontRepository()) {}

  public async listItems(filter: ItemFilter = {}): Promise<StoreItem[]> {
    const query = filter.q?.trim().toLowerCase();
    const category = filter.category?.trim().toLowerCase();
    const items = await this.toItems(await this.repository.listProducts());
    const inCategory = category ? items.filter(item => item.category.toLowerCase() === category) : items;
    if (!query) return inCategory;
    // a word in the product's own name wins ("polo" finds the polo, not every T-shirt);
    // only when nothing is named that way does the same-kind match apply ("أحذية" finds "Sneakers")
    const named = inCategory.filter(item => item.regularFitSlogan.toLowerCase().includes(query));
    return named.length ? named : inCategory.filter(item => sameKind(query, `${item.regularFitSlogan} ${item.category}`));
  }

  public async getItem(id: string): Promise<StoreItem> {
    const product = await this.requireProduct(id);
    return this.toItem(product);
  }

  public async createItem(input: ItemInput): Promise<StoreItem> {
    const image = requiredText(inputImage(input), 'image');
    const title = requiredText(input.regularFitSlogan, 'regularFitSlogan');
    const price = validPrice(input.price);
    const categoryName = requiredText(input.category, 'category');
    const categoryId = await this.resolveCategoryId(categoryName);
    const product = await this.repository.createProduct({
      id: crypto.randomUUID(),
      categoryId,
      title,
      price,
      images: [image]
    });
    await this.repository.seedSizes(product.id);
    return this.toItem(product);
  }

  public async updateItem(id: string, input: ItemInput): Promise<StoreItem> {
    const title = optionalText(input.regularFitSlogan, 'regularFitSlogan');
    const price = optionalPrice(input.price);
    const image = optionalText(inputImage(input), 'image');
    const categoryName = optionalText(input.category, 'category');

    const current = await this.requireProduct(id);
    const categoryId = categoryName === undefined ? undefined : await this.resolveCategoryId(categoryName);
    const images = image === undefined ? undefined : [image, ...parseImages(current.images).slice(1)];

    const updated = await this.repository.updateProduct(id, { title, price, categoryId, images });
    return this.toItem(updated);
  }

  public async deleteItem(id: string): Promise<void> {
    await this.requireProduct(id);
    try {
      await this.repository.deleteProduct(id);
    } catch (error) {
      if (isForeignKeyError(error)) {
        throw new StorefrontError(409, 'Item is referenced by carts or orders');
      }
      throw error;
    }
  }

  public async listCategories(): Promise<StoreCategory[]> {
    return (await this.repository.listCategories()).map(toStoreCategory);
  }

  public async createCategory(input: { name?: unknown }): Promise<StoreCategory> {
    const name = requiredText(input.name, 'name');
    const slug = slugify(name);
    this.assertCategoryFree(await this.repository.listCategories(), name, slug);
    const created = await this.repository.createCategory({
      id: crypto.randomUUID(),
      nameAr: name,
      nameEn: name,
      slug
    });
    return toStoreCategory(created);
  }

  public async updateCategory(id: string, input: { name?: unknown }): Promise<StoreCategory> {
    const name = requiredText(input.name, 'name');
    const categories = await this.repository.listCategories();
    const category = categories.find(entry => entry.id === id);
    if (!category) throw new StorefrontError(404, 'Category not found');
    const slug = slugify(name);
    this.assertCategoryFree(
      categories.filter(entry => entry.id !== id),
      name,
      slug
    );
    const keepsArabic = category.nameAr !== '' && category.nameAr !== category.nameEn;
    const updated = await this.repository.updateCategory(id, {
      nameEn: name,
      nameAr: keepsArabic ? category.nameAr : name,
      slug
    });
    return toStoreCategory(updated);
  }

  public async deleteCategory(id: string): Promise<void> {
    const category = await this.repository.findCategory(id);
    if (!category) throw new StorefrontError(404, 'Category not found');
    if ((await this.repository.countProductsInCategory(id)) > 0) {
      throw new StorefrontError(409, 'Category still has items');
    }
    await this.repository.deleteCategory(id);
  }

  public async listFavorites(deviceId: string | undefined): Promise<StoreItem[]> {
    const device = this.requireDevice(deviceId);
    const favorites = await this.repository.listFavoritesOfDevice(device);
    if (favorites.length === 0) return [];
    const products = await this.repository.findProducts(favorites.map(entry => entry.itemId));
    return this.toItems(products);
  }

  public async toggleFavorite(deviceId: string | undefined, itemId: unknown): Promise<ToggleResult> {
    const device = this.requireDevice(deviceId);
    const targetId = requiredText(itemId, 'itemId');
    await this.requireProduct(targetId);
    const existing = await this.repository.findFavorite(device, targetId);
    if (existing) {
      await this.repository.deleteFavorite(existing.id);
    } else {
      await this.repository.createFavorite({ id: crypto.randomUUID(), deviceId: device, itemId: targetId });
    }
    return { favorited: !existing, itemId: targetId };
  }

  public async listAllFavorites(): Promise<StoreFavorite[]> {
    return (await this.repository.listAllFavorites()).map(toStoreFavorite);
  }

  public async listReviews(itemId: string): Promise<ReviewSummary> {
    await this.requireProduct(itemId);
    const reviews = await this.repository.listReviews(itemId);
    return summariseReviews(reviews.map(toStoreReview));
  }

  public async addReview(itemId: string, input: ReviewInput, deviceId: string | undefined): Promise<StoreReview> {
    await this.requireProduct(itemId);
    const device = this.requireDevice(deviceId);
    const rating = validRating(input.rating);
    const comment = validComment(input.comment);
    const created = await this.repository.createReview({
      id: crypto.randomUUID(),
      itemId,
      deviceId: device,
      authorName: device,
      rating,
      comment
    });
    return toStoreReview(created);
  }

  public async listItemSizes(itemId: string): Promise<StoreSize[]> {
    await this.requireProduct(itemId);
    await this.ensureSizesSeeded();
    return (await this.repository.listSizes(itemId)).map(toStoreSize);
  }

  public async listAllSizes(): Promise<AdminStoreSize[]> {
    await this.ensureSizesSeeded();
    const [sizes, products] = await Promise.all([this.repository.listAllSizes(), this.repository.listProducts()]);
    const titles = new Map(products.map(product => [product.id, product.titleEn]));
    return sizes
      .filter(size => titles.has(size.itemId))
      .map(size => ({ ...toStoreSize(size), itemTitle: titles.get(size.itemId) ?? '' }));
  }

  /** The item id may come from the URL or from the request body, so it is validated as text first. */
  public async createSize(rawItemId: unknown, input: SizeInput): Promise<StoreSize> {
    const title = validSizeTitle(input.title);
    const requestedOrder = optionalSortOrder(input.sortOrder);
    const itemId = requiredText(rawItemId, 'itemId');
    await this.requireProduct(itemId);
    await this.ensureSizesSeeded();
    if (await this.repository.findSizeByTitle(itemId, title)) {
      throw new StorefrontError(409, 'Size already exists for this item');
    }
    const current = await this.repository.listSizes(itemId);
    const sortOrder = requestedOrder ?? current.reduce((max, size) => Math.max(max, size.sortOrder + 1), 0);
    const created = await this.repository.createSize({ id: crypto.randomUUID(), itemId, title, sortOrder });
    return toStoreSize(created);
  }

  public async updateSize(id: string, input: SizeInput): Promise<StoreSize> {
    const title = input.title === undefined ? undefined : validSizeTitle(input.title);
    const sortOrder = optionalSortOrder(input.sortOrder);
    const size = await this.requireSize(id);
    if (title !== undefined && title !== size.title) {
      const clash = await this.repository.findSizeByTitle(size.itemId, title);
      if (clash && clash.id !== id) throw new StorefrontError(409, 'Size already exists for this item');
    }
    const updated = await this.repository.updateSize(id, { title, sortOrder });
    return toStoreSize(updated);
  }

  public async deleteSize(id: string): Promise<StoreSize> {
    const size = await this.requireSize(id);
    await this.repository.deleteSize(id);
    return toStoreSize(size);
  }

  /** Items created before sizes existed get S/M/L once, the first time sizes are used. */
  private ensureSizesSeeded(): Promise<void> {
    if (!this.sizesSeeded) {
      this.sizesSeeded = this.repository.seedMissingSizes().then(
        () => undefined,
        error => {
          this.sizesSeeded = null;
          throw error;
        }
      );
    }
    return this.sizesSeeded;
  }

  private async requireSize(id: string): Promise<SizeRecord> {
    const size = await this.repository.findSize(id);
    if (!size) throw new StorefrontError(404, 'Size not found');
    return size;
  }

  private async requireProduct(id: string): Promise<ProductRecord> {
    const product = await this.repository.findProduct(id);
    if (!product) throw new StorefrontError(404, 'Item not found');
    return product;
  }

  private async toItems(products: ProductRecord[]): Promise<StoreItem[]> {
    const names = new Map(
      (await this.repository.listCategories()).map(category => [category.id, toStoreCategory(category).name])
    );
    return products.map(product => toStoreItem(product, names.get(product.categoryId) ?? ''));
  }

  private async toItem(product: ProductRecord): Promise<StoreItem> {
    const category = await this.repository.findCategory(product.categoryId);
    return toStoreItem(product, category ? toStoreCategory(category).name : '');
  }

  /** Items name their category as text; an unknown name creates the category on the fly. */
  private async resolveCategoryId(name: string): Promise<string> {
    const slug = slugify(name);
    const categories = await this.repository.listCategories();
    const existing = categories.find(entry => hasName(entry, name) || entry.slug === slug);
    if (existing) return existing.id;
    const created = await this.repository.createCategory({
      id: crypto.randomUUID(),
      nameAr: name,
      nameEn: name,
      slug
    });
    return created.id;
  }

  private requireDevice(deviceId: string | undefined): string {
    if (typeof deviceId !== 'string' || deviceId.trim() === '') {
      throw new StorefrontError(400, 'x-device-id header is required');
    }
    return deviceId.trim();
  }

  private assertCategoryFree(categories: CategoryRecord[], name: string, slug: string): void {
    if (categories.some(entry => hasName(entry, name) || entry.slug === slug)) {
      throw new StorefrontError(409, 'Category already exists');
    }
  }
}
