import { Router, Request, Response } from 'express';
import { authenticateUser, requireAdmin } from '../../core/auth.middleware';
import { db } from '../../core/db';
import { ReviewsService, parseReviewFilters } from './reviews.service';
import { NotificationsService } from './notifications.service';

export const interactionsRouter = Router();

interactionsRouter.get('/reviews/product/:productId', async (req: Request, res: Response): Promise<void> => {
  try {
    const productId = Array.isArray(req.params.productId) ? req.params.productId[0] : req.params.productId;
    const reviews = await ReviewsService.getProductReviews(productId);
    res.status(200).json({ reviews });
  } catch (err: unknown) {
    const status = (err as { statusCode?: number }).statusCode || 500;
    res.status(status).json({ error: (err as Error).message });
  }
});

interactionsRouter.post('/reviews', authenticateUser, async (req: Request, res: Response): Promise<void> => {
  try {
    const { productId, rating, comment } = req.body;
    const review = await ReviewsService.createReview(req.user!.id, {
      productId,
      rating,
      comment
    });
    res.status(201).json({ message: 'Review added successfully', review });
  } catch (err: unknown) {
    const status = (err as { statusCode?: number }).statusCode || 500;
    res.status(status).json({ error: (err as Error).message });
  }
});

interactionsRouter.delete('/reviews/:id', authenticateUser, async (req: Request, res: Response): Promise<void> => {
  try {
    const reviewId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    await ReviewsService.deleteReview(reviewId, req.user!.id, req.user!.role === 'ADMIN');
    res.status(200).json({ message: 'Review deleted successfully' });
  } catch (err: unknown) {
    const status = (err as { statusCode?: number }).statusCode || 500;
    res.status(status).json({ error: (err as Error).message });
  }
});

interactionsRouter.get('/admin/reviews', authenticateUser, requireAdmin, async (req: Request, res: Response): Promise<void> => {
  try {
    const filters = parseReviewFilters(req.query as Record<string, unknown>);
    const reviews = await ReviewsService.getAllReviews(filters);
    res.status(200).json({ reviews, total: reviews.length });
  } catch (err: unknown) {
    const status = (err as { statusCode?: number }).statusCode || 500;
    res.status(status).json({ error: (err as Error).message });
  }
});

interactionsRouter.delete('/admin/reviews/:id', authenticateUser, requireAdmin, async (req: Request, res: Response): Promise<void> => {
  try {
    const reviewId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    await ReviewsService.deleteAdminReview(reviewId);
    res.status(200).json({ message: 'Review deleted by administrator' });
  } catch (err: unknown) {
    const status = (err as { statusCode?: number }).statusCode || 500;
    res.status(status).json({ error: (err as Error).message });
  }
});

interactionsRouter.get('/notifications', authenticateUser, async (req: Request, res: Response): Promise<void> => {
  try {
    const notifications = await NotificationsService.getUserNotifications(req.user!.id);
    const unreadCount = notifications.filter(n => !n.isRead).length;
    res.status(200).json({ notifications, unreadCount });
  } catch (err: unknown) {
    const status = (err as { statusCode?: number }).statusCode || 500;
    res.status(status).json({ error: (err as Error).message });
  }
});

interactionsRouter.patch('/notifications/read-all', authenticateUser, async (req: Request, res: Response): Promise<void> => {
  try {
    const result = await NotificationsService.markAllAsRead(req.user!.id);
    res.status(200).json({ message: 'All notifications marked as read', ...result });
  } catch (err: unknown) {
    const status = (err as { statusCode?: number }).statusCode || 500;
    res.status(status).json({ error: (err as Error).message });
  }
});

interactionsRouter.patch('/notifications/:id/read', authenticateUser, async (req: Request, res: Response): Promise<void> => {
  try {
    const notificationId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const notification = await NotificationsService.markAsRead(req.user!.id, notificationId);
    res.status(200).json({ message: 'Notification marked as read', notification });
  } catch (err: unknown) {
    const status = (err as { statusCode?: number }).statusCode || 500;
    res.status(status).json({ error: (err as Error).message });
  }
});

interactionsRouter.delete('/notifications/:id', authenticateUser, async (req: Request, res: Response): Promise<void> => {
  try {
    const notificationId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    await NotificationsService.deleteNotification(req.user!.id, notificationId);
    res.status(200).json({ message: 'Notification deleted' });
  } catch (err: unknown) {
    const status = (err as { statusCode?: number }).statusCode || 500;
    res.status(status).json({ error: (err as Error).message });
  }
});

interactionsRouter.get('/admin/users', authenticateUser, requireAdmin, async (_req: Request, res: Response): Promise<void> => {
  try {
    const users = await db.user.findMany({ orderBy: { createdAt: 'desc' } });
    const sanitizedUsers = users.map(u => ({
      id: u.id,
      email: u.email,
      name: u.name,
      role: u.role,
      createdAt: u.createdAt,
      updatedAt: u.updatedAt
    }));
    res.status(200).json({ users: sanitizedUsers, total: sanitizedUsers.length });
  } catch (err: unknown) {
    const status = (err as { statusCode?: number }).statusCode || 500;
    res.status(status).json({ error: (err as Error).message });
  }
});

export default interactionsRouter;
