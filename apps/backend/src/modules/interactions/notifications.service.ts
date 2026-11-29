import { db, Notification } from '../../core/db';

export interface CreateNotificationDto {
  userId: string;
  titleAr: string;
  titleEn: string;
  bodyAr: string;
  bodyEn: string;
}

export class NotificationsService {
  public static async getUserNotifications(userId: string): Promise<Notification[]> {
    return await db.notification.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' }
    });
  }

  public static async createNotification(dto: CreateNotificationDto): Promise<Notification> {
    return await db.notification.create({
      data: {
        userId: dto.userId,
        titleAr: dto.titleAr,
        titleEn: dto.titleEn,
        bodyAr: dto.bodyAr,
        bodyEn: dto.bodyEn,
        isRead: false,
        createdAt: new Date()
      }
    });
  }

  public static async markAsRead(userId: string, notificationId: string): Promise<Notification> {
    const notification = await db.notification.findUnique({ where: { id: notificationId } });
    if (!notification || notification.userId !== userId) {
      const err = new Error('Notification not found');
      (err as Error & { statusCode: number }).statusCode = 404;
      throw err;
    }

    return await db.notification.update({
      where: { id: notificationId },
      data: { isRead: true }
    });
  }

  public static async markAllAsRead(userId: string): Promise<{ updatedCount: number }> {
    const userNotifications = await db.notification.findMany({
      where: { userId, isRead: false }
    });

    for (const notif of userNotifications) {
      await db.notification.update({
        where: { id: notif.id },
        data: { isRead: true }
      });
    }

    return { updatedCount: userNotifications.length };
  }

  public static async deleteNotification(userId: string, notificationId: string): Promise<void> {
    const notification = await db.notification.findUnique({ where: { id: notificationId } });
    if (!notification || notification.userId !== userId) {
      const err = new Error('Notification not found');
      (err as Error & { statusCode: number }).statusCode = 404;
      throw err;
    }

    await db.notification.delete({ where: { id: notificationId } });
  }
}

export default NotificationsService;
