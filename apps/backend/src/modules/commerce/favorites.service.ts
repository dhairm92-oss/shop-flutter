import { db, Favorite, Product } from '../../core/db';

export interface FavoriteWithProduct extends Favorite {
  product?: Product;
}

export class FavoritesService {
  public static async getFavorites(userId: string): Promise<FavoriteWithProduct[]> {
    const favorites = await db.favorite.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' }
    });

    const result: FavoriteWithProduct[] = [];
    for (const fav of favorites) {
      const product = await db.product.findUnique({ where: { id: fav.productId } });
      result.push({
        ...fav,
        product: product || undefined
      });
    }

    return result;
  }

  public static async toggleFavorite(userId: string, productId: string): Promise<{ favorited: boolean; message: string }> {
    const product = await db.product.findUnique({ where: { id: productId } });
    if (!product) {
      const err = new Error('Product not found');
      (err as Error & { statusCode: number }).statusCode = 404;
      throw err;
    }

    const existing = await db.favorite.findFirst({
      where: {
        userId,
        productId
      }
    });

    if (existing) {
      await db.favorite.delete({ where: { id: existing.id } });
      return {
        favorited: false,
        message: 'Product removed from favorites'
      };
    }

    await db.favorite.create({
      data: {
        userId,
        productId,
        createdAt: new Date()
      }
    });

    return {
      favorited: true,
      message: 'Product added to favorites'
    };
  }

  public static async isFavorited(userId: string, productId: string): Promise<boolean> {
    const existing = await db.favorite.findFirst({
      where: { userId, productId }
    });
    return !!existing;
  }
}
