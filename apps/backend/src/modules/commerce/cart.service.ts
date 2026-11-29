import { db, CartItem, Product } from '../../core/db';

export interface AddCartItemDto {
  productId: string;
  quantity: number;
  size?: string;
  color?: string;
}

export interface UpdateCartItemDto {
  quantity?: number;
  size?: string;
  color?: string;
}

export interface EnrichedCartItem extends CartItem {
  product?: Product;
  itemTotal: number;
}

export interface CartSummary {
  items: EnrichedCartItem[];
  totalQuantity: number;
  subtotal: number;
  total: number;
}

export class CartService {
  public static async getCart(userId: string): Promise<CartSummary> {
    const items = await db.cartItem.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' }
    });

    let totalQuantity = 0;
    let subtotal = 0;
    const enrichedItems: EnrichedCartItem[] = [];

    for (const item of items) {
      const product = await db.product.findUnique({ where: { id: item.productId } });
      const price = product ? product.price : 0;
      const itemTotal = price * item.quantity;

      totalQuantity += item.quantity;
      subtotal += itemTotal;

      enrichedItems.push({
        ...item,
        product: product || undefined,
        itemTotal
      });
    }

    return {
      items: enrichedItems,
      totalQuantity,
      subtotal,
      total: subtotal
    };
  }

  public static async addItem(userId: string, dto: AddCartItemDto): Promise<CartItem> {
    const quantity = Math.max(1, Math.floor(dto.quantity || 1));
    const size = dto.size?.trim() || 'M';
    const color = dto.color?.trim() || 'Default';

    const product = await db.product.findUnique({ where: { id: dto.productId } });
    if (!product) {
      const err = new Error('Product not found');
      (err as Error & { statusCode: number }).statusCode = 404;
      throw err;
    }

    if (product.stock < quantity) {
      const err = new Error('Requested quantity exceeds available stock');
      (err as Error & { statusCode: number }).statusCode = 400;
      throw err;
    }

    const existingItems = await db.cartItem.findMany({
      where: {
        userId,
        productId: dto.productId
      }
    });

    const match = existingItems.find(i => i.size === size && i.color === color);
    if (match) {
      const newQuantity = match.quantity + quantity;
      if (newQuantity > product.stock) {
        const err = new Error('Total quantity exceeds available stock');
        (err as Error & { statusCode: number }).statusCode = 400;
        throw err;
      }

      return await db.cartItem.update({
        where: { id: match.id },
        data: { quantity: newQuantity }
      });
    }

    return await db.cartItem.create({
      data: {
        userId,
        productId: dto.productId,
        quantity,
        size,
        color,
        createdAt: new Date()
      }
    });
  }

  public static async updateItem(userId: string, cartItemId: string, dto: UpdateCartItemDto): Promise<CartItem | null> {
    const item = await db.cartItem.findUnique({ where: { id: cartItemId } });
    if (!item || item.userId !== userId) {
      const err = new Error('Cart item not found');
      (err as Error & { statusCode: number }).statusCode = 404;
      throw err;
    }

    if (dto.quantity !== undefined && dto.quantity <= 0) {
      await db.cartItem.delete({ where: { id: cartItemId } });
      return null;
    }

    const product = await db.product.findUnique({ where: { id: item.productId } });
    if (product && dto.quantity !== undefined && dto.quantity > product.stock) {
      const err = new Error('Requested quantity exceeds available stock');
      (err as Error & { statusCode: number }).statusCode = 400;
      throw err;
    }

    return await db.cartItem.update({
      where: { id: cartItemId },
      data: {
        ...(dto.quantity !== undefined ? { quantity: Math.floor(dto.quantity) } : {}),
        ...(dto.size ? { size: dto.size.trim() } : {}),
        ...(dto.color ? { color: dto.color.trim() } : {})
      }
    });
  }

  public static async removeItem(userId: string, cartItemId: string): Promise<void> {
    const item = await db.cartItem.findUnique({ where: { id: cartItemId } });
    if (!item || item.userId !== userId) {
      const err = new Error('Cart item not found');
      (err as Error & { statusCode: number }).statusCode = 404;
      throw err;
    }

    await db.cartItem.delete({ where: { id: cartItemId } });
  }

  public static async clearCart(userId: string): Promise<void> {
    const items = await db.cartItem.findMany({ where: { userId } });
    for (const item of items) {
      await db.cartItem.delete({ where: { id: item.id } });
    }
  }
}
