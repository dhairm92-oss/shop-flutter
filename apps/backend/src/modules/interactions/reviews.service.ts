import { db, Review, WhereCondition } from '../../core/db';

export interface CreateReviewDto {
  productId: string;
  rating: number;
  comment: string;
}

export interface ReviewFilters {
  rating?: number;
  productId?: string;
}

export interface ReviewWithDetails extends Review {
  user?: {
    id: string;
    name: string;
  };
  product?: {
    id: string;
    titleAr: string;
    titleEn: string;
  };
}

function badRequest(message: string): Error {
  const err = new Error(message);
  (err as Error & { statusCode: number }).statusCode = 400;
  return err;
}

function readQueryString(value: unknown, name: string): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'string') throw badRequest(`${name} must be a single value`);
  const trimmed = value.trim();
  return trimmed === '' ? undefined : trimmed;
}

/** Validates the raw query string of the admin reviews list into typed filters. */
export function parseReviewFilters(query: Record<string, unknown>): ReviewFilters {
  const filters: ReviewFilters = {};

  const rawRating = readQueryString(query.rating, 'rating');
  if (rawRating !== undefined) {
    const rating = Number(rawRating);
    if (!/^\d+$/.test(rawRating) || rating < 1 || rating > 5) {
      throw badRequest('rating must be an integer between 1 and 5');
    }
    filters.rating = rating;
  }

  const productId = readQueryString(query.productId, 'productId');
  if (productId !== undefined) filters.productId = productId;

  return filters;
}

export class ReviewsService {
  public static async getProductReviews(productId: string): Promise<ReviewWithDetails[]> {
    const reviews = await db.review.findMany({
      where: { productId },
      orderBy: { createdAt: 'desc' }
    });

    const enriched: ReviewWithDetails[] = [];
    for (const r of reviews) {
      const user = await db.user.findUnique({ where: { id: r.userId } });
      enriched.push({
        ...r,
        user: user ? { id: user.id, name: user.name } : undefined
      });
    }

    return enriched;
  }

  public static async createReview(userId: string, dto: CreateReviewDto): Promise<ReviewWithDetails> {
    if (!dto.productId || typeof dto.productId !== 'string') {
      const err = new Error('Product ID is required');
      (err as Error & { statusCode: number }).statusCode = 400;
      throw err;
    }

    if (typeof dto.rating !== 'number' || dto.rating < 1 || dto.rating > 5) {
      const err = new Error('Rating must be an integer between 1 and 5');
      (err as Error & { statusCode: number }).statusCode = 400;
      throw err;
    }

    if (!dto.comment || typeof dto.comment !== 'string' || !dto.comment.trim()) {
      const err = new Error('Review comment cannot be empty');
      (err as Error & { statusCode: number }).statusCode = 400;
      throw err;
    }

    const product = await db.product.findUnique({ where: { id: dto.productId } });
    if (!product) {
      const err = new Error('Product not found');
      (err as Error & { statusCode: number }).statusCode = 404;
      throw err;
    }

    const review = await db.review.create({
      data: {
        userId,
        productId: dto.productId,
        rating: Math.round(dto.rating),
        comment: dto.comment.trim(),
        createdAt: new Date()
      }
    });

    const user = await db.user.findUnique({ where: { id: userId } });

    return {
      ...review,
      user: user ? { id: user.id, name: user.name } : undefined,
      product: {
        id: product.id,
        titleAr: product.titleAr,
        titleEn: product.titleEn
      }
    };
  }

  public static async getAllReviews(filters: ReviewFilters = {}): Promise<ReviewWithDetails[]> {
    const where: WhereCondition<Review> = {};
    if (filters.rating !== undefined) where.rating = filters.rating;
    if (filters.productId !== undefined) where.productId = filters.productId;

    const reviews = await db.review.findMany({
      where,
      orderBy: { createdAt: 'desc' }
    });
    if (reviews.length === 0) return [];

    const userIds = Array.from(new Set(reviews.map(r => r.userId)));
    const productIds = Array.from(new Set(reviews.map(r => r.productId)));
    const [users, products] = await Promise.all([
      db.user.findMany({ where: { id: { in: userIds } } }),
      db.product.findMany({ where: { id: { in: productIds } } })
    ]);
    const usersById = new Map(users.map(u => [u.id, u]));
    const productsById = new Map(products.map(p => [p.id, p]));

    return reviews.map(r => {
      const user = usersById.get(r.userId);
      const product = productsById.get(r.productId);
      return {
        ...r,
        user: user ? { id: user.id, name: user.name } : undefined,
        product: product ? { id: product.id, titleAr: product.titleAr, titleEn: product.titleEn } : undefined
      };
    });
  }

  public static async deleteReview(reviewId: string, userId?: string, isAdmin: boolean = false): Promise<void> {
    const review = await db.review.findUnique({ where: { id: reviewId } });
    if (!review) {
      const err = new Error('Review not found');
      (err as Error & { statusCode: number }).statusCode = 404;
      throw err;
    }

    if (!isAdmin && review.userId !== userId) {
      const err = new Error('Forbidden: Cannot delete other users review');
      (err as Error & { statusCode: number }).statusCode = 403;
      throw err;
    }

    await db.review.delete({ where: { id: reviewId } });
  }

  public static async deleteAdminReview(reviewId: string): Promise<void> {
    return this.deleteReview(reviewId, undefined, true);
  }
}

export default ReviewsService;
