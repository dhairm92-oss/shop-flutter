import { Router, Request, Response } from 'express';
import { authenticateUser, requireAdmin } from '../../core/auth.middleware';
import { db, OrderStatus } from '../../core/db';
import { CartService } from './cart.service';
import { FavoritesService } from './favorites.service';
import { AddressService } from './address.service';

export const commerceRouter = Router();

// ==================== CART ROUTES ====================

commerceRouter.get('/cart', authenticateUser, async (req: Request, res: Response): Promise<void> => {
  try {
    const cart = await CartService.getCart(req.user!.id);
    res.status(200).json(cart);
  } catch (err: unknown) {
    const status = (err as { statusCode?: number }).statusCode || 500;
    res.status(status).json({ error: (err as Error).message });
  }
});

commerceRouter.post('/cart/items', authenticateUser, async (req: Request, res: Response): Promise<void> => {
  try {
    const { productId, quantity, size, color } = req.body;
    if (!productId || typeof productId !== 'string') {
      res.status(400).json({ error: 'Valid productId is required' });
      return;
    }

    const item = await CartService.addItem(req.user!.id, {
      productId,
      quantity: typeof quantity === 'number' ? quantity : 1,
      size,
      color
    });

    res.status(201).json({ message: 'Item added to cart', item });
  } catch (err: unknown) {
    const status = (err as { statusCode?: number }).statusCode || 500;
    res.status(status).json({ error: (err as Error).message });
  }
});

commerceRouter.patch('/cart/items/:id', authenticateUser, async (req: Request, res: Response): Promise<void> => {
  try {
    const cartItemId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const { quantity, size, color } = req.body;

    const item = await CartService.updateItem(req.user!.id, cartItemId, {
      quantity: typeof quantity === 'number' ? quantity : undefined,
      size,
      color
    });

    res.status(200).json({
      message: item ? 'Cart item updated' : 'Cart item removed',
      item
    });
  } catch (err: unknown) {
    const status = (err as { statusCode?: number }).statusCode || 500;
    res.status(status).json({ error: (err as Error).message });
  }
});

commerceRouter.delete('/cart/items/:id', authenticateUser, async (req: Request, res: Response): Promise<void> => {
  try {
    const cartItemId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    await CartService.removeItem(req.user!.id, cartItemId);
    res.status(200).json({ message: 'Cart item removed successfully' });
  } catch (err: unknown) {
    const status = (err as { statusCode?: number }).statusCode || 500;
    res.status(status).json({ error: (err as Error).message });
  }
});

// ==================== FAVORITES ROUTES ====================

commerceRouter.get('/favorites', authenticateUser, async (req: Request, res: Response): Promise<void> => {
  try {
    const favorites = await FavoritesService.getFavorites(req.user!.id);
    res.status(200).json({ favorites });
  } catch (err: unknown) {
    const status = (err as { statusCode?: number }).statusCode || 500;
    res.status(status).json({ error: (err as Error).message });
  }
});

commerceRouter.post('/favorites/toggle', authenticateUser, async (req: Request, res: Response): Promise<void> => {
  try {
    const { productId } = req.body;
    if (!productId || typeof productId !== 'string') {
      res.status(400).json({ error: 'Valid productId is required' });
      return;
    }

    const result = await FavoritesService.toggleFavorite(req.user!.id, productId);
    res.status(200).json(result);
  } catch (err: unknown) {
    const status = (err as { statusCode?: number }).statusCode || 500;
    res.status(status).json({ error: (err as Error).message });
  }
});

// ==================== ADDRESSES ROUTES ====================

commerceRouter.get('/addresses', authenticateUser, async (req: Request, res: Response): Promise<void> => {
  try {
    const addresses = await AddressService.getAddresses(req.user!.id);
    res.status(200).json({ addresses });
  } catch (err: unknown) {
    const status = (err as { statusCode?: number }).statusCode || 500;
    res.status(status).json({ error: (err as Error).message });
  }
});

commerceRouter.post('/addresses', authenticateUser, async (req: Request, res: Response): Promise<void> => {
  try {
    const { title, city, street, phone, isDefault } = req.body;
    const address = await AddressService.createAddress(req.user!.id, {
      title,
      city,
      street,
      phone,
      isDefault
    });
    res.status(201).json({ message: 'Address created successfully', address });
  } catch (err: unknown) {
    const status = (err as { statusCode?: number }).statusCode || 500;
    res.status(status).json({ error: (err as Error).message });
  }
});

commerceRouter.put('/addresses/:id', authenticateUser, async (req: Request, res: Response): Promise<void> => {
  try {
    const addressId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const { title, city, street, phone, isDefault } = req.body;
    const address = await AddressService.updateAddress(req.user!.id, addressId, {
      title,
      city,
      street,
      phone,
      isDefault
    });
    res.status(200).json({ message: 'Address updated successfully', address });
  } catch (err: unknown) {
    const status = (err as { statusCode?: number }).statusCode || 500;
    res.status(status).json({ error: (err as Error).message });
  }
});

commerceRouter.patch('/addresses/:id/default', authenticateUser, async (req: Request, res: Response): Promise<void> => {
  try {
    const addressId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const address = await AddressService.setDefaultAddress(req.user!.id, addressId);
    res.status(200).json({ message: 'Default address updated', address });
  } catch (err: unknown) {
    const status = (err as { statusCode?: number }).statusCode || 500;
    res.status(status).json({ error: (err as Error).message });
  }
});

commerceRouter.delete('/addresses/:id', authenticateUser, async (req: Request, res: Response): Promise<void> => {
  try {
    const addressId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    await AddressService.deleteAddress(req.user!.id, addressId);
    res.status(200).json({ message: 'Address deleted successfully' });
  } catch (err: unknown) {
    const status = (err as { statusCode?: number }).statusCode || 500;
    res.status(status).json({ error: (err as Error).message });
  }
});

// ==================== ORDERS & CHECKOUT ROUTES ====================

commerceRouter.post('/orders', authenticateUser, async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = req.user!.id;
    const { addressId, paymentMethod = 'MOCK_CARD' } = req.body;

    if (!addressId || typeof addressId !== 'string') {
      res.status(400).json({ error: 'Delivery address ID is required' });
      return;
    }

    const address = await db.address.findUnique({ where: { id: addressId } });
    if (!address || address.userId !== userId) {
      res.status(404).json({ error: 'Delivery address not found' });
      return;
    }

    const cart = await CartService.getCart(userId);
    if (cart.items.length === 0) {
      res.status(400).json({ error: 'Cart is empty. Please add items to checkout.' });
      return;
    }

    for (const item of cart.items) {
      if (!item.product) {
        res.status(400).json({ error: `Product no longer exists for cart item: ${item.id}` });
        return;
      }
      if (item.product.stock < item.quantity) {
        res.status(400).json({
          error: `Insufficient stock for product ${item.product.titleEn}. Available: ${item.product.stock}, requested: ${item.quantity}`
        });
        return;
      }
    }

    const order = await db.order.create({
      data: {
        userId,
        totalAmount: cart.total,
        status: 'PENDING',
        addressId,
        paymentStatus: `PAID_${paymentMethod.toUpperCase()}`,
        createdAt: new Date()
      }
    });

    const createdItems = [];
    for (const item of cart.items) {
      const orderItem = await db.orderItem.create({
        data: {
          orderId: order.id,
          productId: item.productId,
          quantity: item.quantity,
          unitPrice: item.product!.price,
          size: item.size,
          color: item.color
        }
      });
      createdItems.push(orderItem);

      await db.product.update({
        where: { id: item.productId },
        data: { stock: item.product!.stock - item.quantity }
      });
    }

    await CartService.clearCart(userId);

    await db.notification.create({
      data: {
        userId,
        titleAr: 'تم إنشاء طلبك بنجاح',
        titleEn: 'Order Created Successfully',
        bodyAr: `تم استلام طلبك رقم #${order.id.slice(0, 8)} بمبلغ ${order.totalAmount} ر.س`,
        bodyEn: `Your order #${order.id.slice(0, 8)} with total ${order.totalAmount} SAR has been placed.`,
        isRead: false,
        createdAt: new Date()
      }
    });

    res.status(201).json({
      message: 'Order created successfully and mock payment processed',
      order: {
        ...order,
        items: createdItems,
        address
      }
    });
  } catch (err: unknown) {
    const status = (err as { statusCode?: number }).statusCode || 500;
    res.status(status).json({ error: (err as Error).message });
  }
});

commerceRouter.get('/orders', authenticateUser, async (req: Request, res: Response): Promise<void> => {
  try {
    const orders = await db.order.findMany({
      where: { userId: req.user!.id },
      orderBy: { createdAt: 'desc' }
    });

    const ordersWithDetails = [];
    for (const order of orders) {
      const items = await db.orderItem.findMany({ where: { orderId: order.id } });
      const address = await db.address.findUnique({ where: { id: order.addressId } });
      ordersWithDetails.push({
        ...order,
        items,
        address
      });
    }

    res.status(200).json({ orders: ordersWithDetails });
  } catch (err: unknown) {
    const status = (err as { statusCode?: number }).statusCode || 500;
    res.status(status).json({ error: (err as Error).message });
  }
});

commerceRouter.get('/orders/:id', authenticateUser, async (req: Request, res: Response): Promise<void> => {
  try {
    const orderId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const order = await db.order.findUnique({ where: { id: orderId } });

    if (!order) {
      res.status(404).json({ error: 'Order not found' });
      return;
    }

    if (req.user!.role !== 'ADMIN' && order.userId !== req.user!.id) {
      res.status(403).json({ error: 'Forbidden: You do not have access to this order' });
      return;
    }

    const items = await db.orderItem.findMany({ where: { orderId: order.id } });
    const enrichedItems = [];
    for (const item of items) {
      const product = await db.product.findUnique({ where: { id: item.productId } });
      enrichedItems.push({ ...item, product });
    }

    const address = await db.address.findUnique({ where: { id: order.addressId } });

    res.status(200).json({
      order: {
        ...order,
        items: enrichedItems,
        address
      }
    });
  } catch (err: unknown) {
    const status = (err as { statusCode?: number }).statusCode || 500;
    res.status(status).json({ error: (err as Error).message });
  }
});

commerceRouter.get('/admin/orders', authenticateUser, requireAdmin, async (_req: Request, res: Response): Promise<void> => {
  try {
    const orders = await db.order.findMany({
      orderBy: { createdAt: 'desc' }
    });

    const enrichedOrders = [];
    for (const order of orders) {
      const user = await db.user.findUnique({ where: { id: order.userId } });
      const items = await db.orderItem.findMany({ where: { orderId: order.id } });
      const address = await db.address.findUnique({ where: { id: order.addressId } });
      enrichedOrders.push({
        ...order,
        user: user ? { id: user.id, name: user.name, email: user.email } : undefined,
        items,
        address
      });
    }

    res.status(200).json({ orders: enrichedOrders });
  } catch (err: unknown) {
    const status = (err as { statusCode?: number }).statusCode || 500;
    res.status(status).json({ error: (err as Error).message });
  }
});

commerceRouter.patch('/admin/orders/:id/status', authenticateUser, requireAdmin, async (req: Request, res: Response): Promise<void> => {
  try {
    const orderId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const { status } = req.body;

    const allowedStatuses: OrderStatus[] = ['PENDING', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED'];
    if (!status || !allowedStatuses.includes(status)) {
      res.status(400).json({
        error: 'Invalid order status',
        allowed: allowedStatuses
      });
      return;
    }

    const order = await db.order.findUnique({ where: { id: orderId } });
    if (!order) {
      res.status(404).json({ error: 'Order not found' });
      return;
    }

    const updatedOrder = await db.order.update({
      where: { id: orderId },
      data: { status }
    });

    await db.notification.create({
      data: {
        userId: order.userId,
        titleAr: 'تحديث حالة الطلب',
        titleEn: 'Order Status Updated',
        bodyAr: `تم تحديث حالة طلبك #${order.id.slice(0, 8)} إلى: ${status}`,
        bodyEn: `Your order #${order.id.slice(0, 8)} status was updated to: ${status}`,
        isRead: false,
        createdAt: new Date()
      }
    });

    res.status(200).json({
      message: 'Order status updated successfully',
      order: updatedOrder
    });
  } catch (err: unknown) {
    const status = (err as { statusCode?: number }).statusCode || 500;
    res.status(status).json({ error: (err as Error).message });
  }
});
