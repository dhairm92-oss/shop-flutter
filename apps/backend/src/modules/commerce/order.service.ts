import { db, Order, OrderItem, OrderStatus, Product, Address } from '../../core/db';

export interface CreateOrderItemInput {
  productId: string;
  quantity: number;
  size?: string;
  color?: string;
  unitPrice?: number;
}

export interface CreateOrderDto {
  addressId?: string;
  paymentMethod?: string;
  items?: CreateOrderItemInput[];
}

export interface EnrichedOrderItem extends OrderItem {
  product?: Product;
}

export interface OrderWithDetails extends Order {
  items: EnrichedOrderItem[];
  address?: Address;
}

export class OrderService {
  public static async createOrder(
    userId: string,
    dto?: string | CreateOrderDto
  ): Promise<OrderWithDetails> {
    let targetAddressId: string | undefined;
    let inputItems: CreateOrderItemInput[] | undefined;

    if (typeof dto === 'string') {
      targetAddressId = dto;
    } else if (dto && typeof dto === 'object') {
      targetAddressId = dto.addressId;
      inputItems = dto.items;
    }

    if (targetAddressId) {
      const address = await db.address.findUnique({ where: { id: targetAddressId } });
      if (!address || address.userId !== userId) {
        const err = new Error('Shipping address not found');
        (err as Error & { statusCode: number }).statusCode = 404;
        throw err;
      }
    } else {
      const defaultAddr = await db.address.findFirst({ where: { userId, isDefault: true } });
      if (defaultAddr) {
        targetAddressId = defaultAddr.id;
      } else {
        const anyAddr = await db.address.findFirst({ where: { userId } });
        if (anyAddr) {
          targetAddressId = anyAddr.id;
        } else {
          const err = new Error('Shipping address is required');
          (err as Error & { statusCode: number }).statusCode = 400;
          throw err;
        }
      }
    }

    const cartItems = await db.cartItem.findMany({ where: { userId } });
    const isFromCart = cartItems.length > 0;
    const itemsToProcess: CreateOrderItemInput[] = isFromCart
      ? cartItems.map(ci => ({
          productId: ci.productId,
          quantity: ci.quantity,
          size: ci.size,
          color: ci.color
        }))
      : inputItems || [];

    if (itemsToProcess.length === 0) {
      const err = new Error('Cart is empty');
      (err as Error & { statusCode: number }).statusCode = 400;
      throw err;
    }

    let totalAmount = 0;
    const validatedItems: Array<{
      productId: string;
      quantity: number;
      unitPrice: number;
      size: string;
      color: string;
    }> = [];

    for (const item of itemsToProcess) {
      const product = await db.product.findUnique({ where: { id: item.productId } });
      if (!product) {
        const err = new Error(`Product not found: ${item.productId}`);
        (err as Error & { statusCode: number }).statusCode = 404;
        throw err;
      }

      if (product.stock < item.quantity) {
        const err = new Error(`Requested quantity exceeds available stock for ${product.titleEn || product.titleAr}`);
        (err as Error & { statusCode: number }).statusCode = 400;
        throw err;
      }

      const unitPrice = typeof item.unitPrice === 'number' && item.unitPrice > 0 ? item.unitPrice : product.price;
      totalAmount += unitPrice * item.quantity;

      validatedItems.push({
        productId: item.productId,
        quantity: item.quantity,
        unitPrice,
        size: item.size || 'M',
        color: item.color || 'Default'
      });
    }

    const order = await db.order.create({
      data: {
        userId,
        totalAmount,
        status: 'PENDING',
        addressId: targetAddressId,
        paymentStatus: 'PAID',
        createdAt: new Date()
      }
    });

    const createdItems: OrderItem[] = [];
    for (const item of validatedItems) {
      const orderItem = await db.orderItem.create({
        data: {
          orderId: order.id,
          productId: item.productId,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          size: item.size,
          color: item.color
        }
      });
      createdItems.push(orderItem);

      const currentProduct = await db.product.findUnique({ where: { id: item.productId } });
      if (currentProduct) {
        await db.product.update({
          where: { id: currentProduct.id },
          data: { stock: Math.max(0, currentProduct.stock - item.quantity) }
        });
      }
    }

    if (isFromCart) {
      for (const ci of cartItems) {
        await db.cartItem.delete({ where: { id: ci.id } });
      }
    }

    await db.notification.create({
      data: {
        userId,
        titleAr: 'تم استلام طلبك بنجاح',
        titleEn: 'Order Placed Successfully',
        bodyAr: `تم إنشاء طلبك رقم #${order.id.slice(0, 8)} بمبلغ ${totalAmount} ر.س`,
        bodyEn: `Your order #${order.id.slice(0, 8)} has been placed for ${totalAmount} SAR`,
        isRead: false,
        createdAt: new Date()
      }
    });

    const addressRecord = await db.address.findUnique({ where: { id: targetAddressId } });
    const enrichedItems: EnrichedOrderItem[] = [];
    for (const item of createdItems) {
      const product = await db.product.findUnique({ where: { id: item.productId } });
      enrichedItems.push({
        ...item,
        product: product || undefined
      });
    }

    return {
      ...order,
      items: enrichedItems,
      address: addressRecord || undefined
    };
  }

  public static async checkout(
    userId: string,
    dto?: string | CreateOrderDto
  ): Promise<OrderWithDetails> {
    return this.createOrder(userId, dto);
  }

  public static async getUserOrders(userId: string): Promise<OrderWithDetails[]> {
    const orders = await db.order.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' }
    });

    const enrichedOrders: OrderWithDetails[] = [];
    for (const order of orders) {
      const items = await db.orderItem.findMany({ where: { orderId: order.id } });
      const enrichedItems: EnrichedOrderItem[] = [];
      for (const it of items) {
        const product = await db.product.findUnique({ where: { id: it.productId } });
        enrichedItems.push({
          ...it,
          product: product || undefined
        });
      }
      const address = await db.address.findUnique({ where: { id: order.addressId } });
      enrichedOrders.push({
        ...order,
        items: enrichedItems,
        address: address || undefined
      });
    }

    return enrichedOrders;
  }

  public static async getOrders(userId: string): Promise<OrderWithDetails[]> {
    return this.getUserOrders(userId);
  }

  public static async getOrderById(orderId: string, userId?: string): Promise<OrderWithDetails | null> {
    const order = await db.order.findUnique({ where: { id: orderId } });
    if (!order) {
      return null;
    }

    if (userId && order.userId !== userId) {
      const err = new Error('Access denied to this order');
      (err as Error & { statusCode: number }).statusCode = 403;
      throw err;
    }

    const items = await db.orderItem.findMany({ where: { orderId: order.id } });
    const enrichedItems: EnrichedOrderItem[] = [];
    for (const it of items) {
      const product = await db.product.findUnique({ where: { id: it.productId } });
      enrichedItems.push({
        ...it,
        product: product || undefined
      });
    }
    const address = await db.address.findUnique({ where: { id: order.addressId } });

    return {
      ...order,
      items: enrichedItems,
      address: address || undefined
    };
  }

  public static async getOrder(orderId: string, userId?: string): Promise<OrderWithDetails | null> {
    return this.getOrderById(orderId, userId);
  }

  public static async getAllOrders(): Promise<OrderWithDetails[]> {
    const orders = await db.order.findMany({
      orderBy: { createdAt: 'desc' }
    });

    const enrichedOrders: OrderWithDetails[] = [];
    for (const order of orders) {
      const items = await db.orderItem.findMany({ where: { orderId: order.id } });
      const enrichedItems: EnrichedOrderItem[] = [];
      for (const it of items) {
        const product = await db.product.findUnique({ where: { id: it.productId } });
        enrichedItems.push({
          ...it,
          product: product || undefined
        });
      }
      const address = await db.address.findUnique({ where: { id: order.addressId } });
      enrichedOrders.push({
        ...order,
        items: enrichedItems,
        address: address || undefined
      });
    }

    return enrichedOrders;
  }

  public static async getAdminOrders(): Promise<OrderWithDetails[]> {
    return this.getAllOrders();
  }

  public static async updateOrderStatus(orderId: string, status: OrderStatus): Promise<Order> {
    const order = await db.order.findUnique({ where: { id: orderId } });
    if (!order) {
      const err = new Error('Order not found');
      (err as Error & { statusCode: number }).statusCode = 404;
      throw err;
    }

    const previousStatus = order.status;
    const updatedOrder = await db.order.update({
      where: { id: orderId },
      data: { status }
    });

    if (status === 'CANCELLED' && previousStatus !== 'CANCELLED') {
      const items = await db.orderItem.findMany({ where: { orderId } });
      for (const item of items) {
        const prod = await db.product.findUnique({ where: { id: item.productId } });
        if (prod) {
          await db.product.update({
            where: { id: prod.id },
            data: { stock: prod.stock + item.quantity }
          });
        }
      }
    }

    const statusLabelsAr: Record<OrderStatus, string> = {
      PENDING: 'قيد الانتظار',
      PROCESSING: 'قيد التجهيز',
      SHIPPED: 'تم الشحن',
      DELIVERED: 'تم التوصيل',
      CANCELLED: 'ملغي'
    };

    await db.notification.create({
      data: {
        userId: order.userId,
        titleAr: 'تحديث حالة الطلب',
        titleEn: 'Order Status Updated',
        bodyAr: `تم تحديث حالة طلبك #${order.id.slice(0, 8)} إلى: ${statusLabelsAr[status] || status}`,
        bodyEn: `Your order #${order.id.slice(0, 8)} status has been updated to: ${status}`,
        isRead: false,
        createdAt: new Date()
      }
    });

    return updatedOrder;
  }

  public static async updateStatus(orderId: string, status: OrderStatus): Promise<Order> {
    return this.updateOrderStatus(orderId, status);
  }

  public static async cancelOrder(userId: string, orderId: string): Promise<Order> {
    const order = await db.order.findUnique({ where: { id: orderId } });
    if (!order || order.userId !== userId) {
      const err = new Error('Order not found');
      (err as Error & { statusCode: number }).statusCode = 404;
      throw err;
    }

    if (order.status === 'DELIVERED') {
      const err = new Error('Delivered orders cannot be cancelled');
      (err as Error & { statusCode: number }).statusCode = 400;
      throw err;
    }

    return this.updateOrderStatus(orderId, 'CANCELLED');
  }
}

export default OrderService;
