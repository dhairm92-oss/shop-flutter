import { db, Product, Category } from '../../core/db';

export interface CreateCategoryDto {
  nameAr: string;
  nameEn: string;
  slug: string;
}

export type UpdateCategoryDto = CreateCategoryDto;

export interface CreateProductDto {
  categoryId: string;
  titleAr: string;
  titleEn: string;
  descriptionAr: string;
  descriptionEn: string;
  price: number;
  stock: number;
  images: string[];
}

export interface UpdateProductDto {
  categoryId?: string;
  titleAr?: string;
  titleEn?: string;
  descriptionAr?: string;
  descriptionEn?: string;
  price?: number;
  stock?: number;
  images?: string[];
}

export interface ProductFilterOptions {
  categoryId?: string;
  search?: string;
  minPrice?: number;
  maxPrice?: number;
  sortBy?: 'price_asc' | 'price_desc' | 'newest';
}

export type ProductFieldErrors = Record<string, string>;

export type ProductValidationResult<T> =
  | { ok: true; value: T }
  | { ok: false; fields: ProductFieldErrors; message: string };

const DECIMAL_PATTERN = /^\d+(\.\d+)?$/;
const INTEGER_PATTERN = /^\d+$/;

function parsePrice(raw: unknown): number | null {
  let parsed: number;
  if (typeof raw === 'number') {
    parsed = raw;
  } else if (typeof raw === 'string' && DECIMAL_PATTERN.test(raw.trim())) {
    parsed = Number(raw.trim());
  } else {
    return null;
  }
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function parseStock(raw: unknown): number | null {
  let parsed: number;
  if (typeof raw === 'number') {
    parsed = raw;
  } else if (typeof raw === 'string' && INTEGER_PATTERN.test(raw.trim())) {
    parsed = Number(raw.trim());
  } else {
    return null;
  }
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null;
}

function parseImages(raw: unknown): string[] | null {
  if (typeof raw === 'string') return [raw];
  if (Array.isArray(raw) && raw.every(item => typeof item === 'string')) {
    return raw as string[];
  }
  return null;
}

function collectProductFields(
  body: unknown,
  requireAll: boolean
): { fields: ProductFieldErrors; value: UpdateProductDto } {
  const input = (body !== null && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const fields: ProductFieldErrors = {};
  const value: UpdateProductDto = {};

  const categoryId = input.categoryId;
  if (categoryId === undefined) {
    if (requireAll) fields.categoryId = 'categoryId is required';
  } else if (typeof categoryId !== 'string' || categoryId.trim() === '') {
    fields.categoryId = 'categoryId must be a non-empty string';
  } else {
    value.categoryId = categoryId.trim();
  }

  for (const key of ['titleAr', 'titleEn'] as const) {
    const raw = input[key];
    if (raw === undefined) {
      if (requireAll) fields[key] = `${key} must not be empty`;
    } else if (typeof raw !== 'string' || raw.trim() === '') {
      fields[key] = `${key} must not be empty`;
    } else {
      value[key] = raw.trim();
    }
  }

  for (const key of ['descriptionAr', 'descriptionEn'] as const) {
    const raw = input[key];
    if (raw === undefined) continue;
    if (typeof raw !== 'string') {
      fields[key] = `${key} must be a string`;
    } else {
      value[key] = raw;
    }
  }

  if (input.price === undefined) {
    if (requireAll) fields.price = 'price must be a number greater than 0';
  } else {
    const price = parsePrice(input.price);
    if (price === null) {
      fields.price = 'price must be a number greater than 0';
    } else {
      value.price = price;
    }
  }

  if (input.stock !== undefined) {
    const stock = parseStock(input.stock);
    if (stock === null) {
      fields.stock = 'stock must be a whole number greater than or equal to 0';
    } else {
      value.stock = stock;
    }
  }

  if (input.images !== undefined) {
    const images = parseImages(input.images);
    if (images === null) {
      fields.images = 'images must be a string or an array of strings';
    } else {
      value.images = images;
    }
  }

  return { fields, value };
}

function failure<T>(fields: ProductFieldErrors): ProductValidationResult<T> {
  return { ok: false, fields, message: Object.values(fields).join('; ') };
}

export function validateCreateProduct(body: unknown): ProductValidationResult<CreateProductDto> {
  const { fields, value } = collectProductFields(body, true);
  if (Object.keys(fields).length > 0) {
    return failure(fields);
  }
  return {
    ok: true,
    value: {
      categoryId: value.categoryId as string,
      titleAr: value.titleAr as string,
      titleEn: value.titleEn as string,
      descriptionAr: value.descriptionAr ?? '',
      descriptionEn: value.descriptionEn ?? '',
      price: value.price as number,
      stock: value.stock ?? 0,
      images: value.images ?? []
    }
  };
}

export function validateUpdateProduct(body: unknown): ProductValidationResult<UpdateProductDto> {
  const { fields, value } = collectProductFields(body, false);
  if (Object.keys(fields).length > 0) {
    return failure(fields);
  }
  return { ok: true, value };
}

export function validateCategoryInput(body: unknown): ProductValidationResult<UpdateCategoryDto> {
  const input = (body !== null && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const fields: ProductFieldErrors = {};
  const value: Partial<UpdateCategoryDto> = {};

  for (const key of ['nameAr', 'nameEn', 'slug'] as const) {
    const raw = input[key];
    if (typeof raw !== 'string' || raw.trim() === '') {
      fields[key] = `${key} must not be empty`;
    } else {
      value[key] = key === 'slug' ? raw.trim().toLowerCase() : raw.trim();
    }
  }

  if (Object.keys(fields).length > 0) {
    return failure(fields);
  }
  return { ok: true, value: value as UpdateCategoryDto };
}

function httpError(message: string, statusCode: number): Error {
  const err = new Error(message);
  (err as Error & { statusCode: number }).statusCode = statusCode;
  return err;
}

export class CatalogService {
  public static async getAllCategories(): Promise<Category[]> {
    return await db.category.findMany({
      orderBy: { createdAt: 'desc' }
    });
  }

  public static async createCategory(dto: CreateCategoryDto): Promise<Category> {
    const existing = await db.category.findUnique({
      where: { slug: dto.slug.trim().toLowerCase() }
    });
    if (existing) {
      throw httpError('Category with this slug already exists', 409);
    }

    return await db.category.create({
      data: {
        nameAr: dto.nameAr.trim(),
        nameEn: dto.nameEn.trim(),
        slug: dto.slug.trim().toLowerCase(),
        createdAt: new Date()
      }
    });
  }

  public static async updateCategory(id: string, dto: UpdateCategoryDto): Promise<Category> {
    const category = await db.category.findUnique({ where: { id } });
    if (!category) {
      throw httpError('Category not found', 404);
    }

    const slug = dto.slug.trim().toLowerCase();
    const sameSlug = await db.category.findUnique({ where: { slug } });
    if (sameSlug && sameSlug.id !== id) {
      throw httpError('Category with this slug already exists', 409);
    }

    return await db.category.update({
      where: { id },
      data: {
        nameAr: dto.nameAr.trim(),
        nameEn: dto.nameEn.trim(),
        slug
      }
    });
  }

  public static async deleteCategory(id: string): Promise<void> {
    const category = await db.category.findUnique({ where: { id } });
    if (!category) {
      throw httpError('Category not found', 404);
    }

    const productCount = await db.product.count({ where: { categoryId: id } });
    if (productCount > 0) {
      throw httpError('Cannot delete a category that still has products; move or delete its products first', 409);
    }

    await db.category.delete({ where: { id } });
  }

  public static async getProducts(filters?: ProductFilterOptions): Promise<Product[]> {
    const whereClause: Record<string, unknown> = {};

    if (filters?.categoryId) {
      whereClause.categoryId = filters.categoryId;
    }

    if (filters?.search && filters.search.trim().length > 0) {
      const searchTerm = filters.search.trim();
      whereClause.OR = [
        { titleAr: { contains: searchTerm } },
        { titleEn: { contains: searchTerm } },
        { descriptionAr: { contains: searchTerm } },
        { descriptionEn: { contains: searchTerm } }
      ];
    }

    if (filters?.minPrice !== undefined || filters?.maxPrice !== undefined) {
      const priceFilter: Record<string, number> = {};
      if (filters.minPrice !== undefined) {
        priceFilter.gte = filters.minPrice;
      }
      if (filters.maxPrice !== undefined) {
        priceFilter.lte = filters.maxPrice;
      }
      whereClause.price = priceFilter;
    }

    let orderByClause: Record<string, 'asc' | 'desc'> = { createdAt: 'desc' };
    if (filters?.sortBy === 'price_asc') {
      orderByClause = { price: 'asc' };
    } else if (filters?.sortBy === 'price_desc') {
      orderByClause = { price: 'desc' };
    } else if (filters?.sortBy === 'newest') {
      orderByClause = { createdAt: 'desc' };
    }

    return await db.product.findMany({
      where: whereClause,
      orderBy: orderByClause
    });
  }

  public static async getProductById(id: string): Promise<Product | null> {
    return await db.product.findUnique({
      where: { id }
    });
  }

  public static async createProduct(dto: CreateProductDto): Promise<Product> {
    const category = await db.category.findUnique({
      where: { id: dto.categoryId }
    });
    if (!category) {
      throw httpError('Category not found', 404);
    }

    return await db.product.create({
      data: {
        categoryId: dto.categoryId,
        titleAr: dto.titleAr.trim(),
        titleEn: dto.titleEn.trim(),
        descriptionAr: dto.descriptionAr.trim(),
        descriptionEn: dto.descriptionEn.trim(),
        price: dto.price,
        stock: dto.stock,
        images: dto.images,
        createdAt: new Date()
      }
    });
  }

  public static async updateProduct(id: string, dto: UpdateProductDto): Promise<Product> {
    const product = await db.product.findUnique({ where: { id } });
    if (!product) {
      throw httpError('Product not found', 404);
    }

    if (dto.categoryId) {
      const category = await db.category.findUnique({ where: { id: dto.categoryId } });
      if (!category) {
        throw httpError('Category not found', 404);
      }
    }

    const updateData: Record<string, unknown> = {};
    if (dto.categoryId !== undefined) updateData.categoryId = dto.categoryId;
    if (dto.titleAr !== undefined) updateData.titleAr = dto.titleAr.trim();
    if (dto.titleEn !== undefined) updateData.titleEn = dto.titleEn.trim();
    if (dto.descriptionAr !== undefined) updateData.descriptionAr = dto.descriptionAr.trim();
    if (dto.descriptionEn !== undefined) updateData.descriptionEn = dto.descriptionEn.trim();
    if (dto.price !== undefined) updateData.price = dto.price;
    if (dto.stock !== undefined) updateData.stock = dto.stock;
    if (dto.images !== undefined) updateData.images = dto.images;

    return await db.product.update({
      where: { id },
      data: updateData
    });
  }

  public static async deleteProduct(id: string): Promise<boolean> {
    const product = await db.product.findUnique({ where: { id } });
    if (!product) {
      throw httpError('Product not found', 404);
    }
    await db.product.delete({ where: { id } });
    return true;
  }
}
