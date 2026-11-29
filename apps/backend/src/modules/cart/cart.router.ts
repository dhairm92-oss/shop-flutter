import { Router } from 'express';
import { requireStorefrontAdmin } from '../storefront/storefront.controller';
import { createCartController } from './cart.controller';
import { CartRepository } from './cart.repository';
import { COURIER_PAGE } from './courier.page';
import { CartService } from './cart.service';

/** Built on demand so importing the module never opens the database. */
export function createCartRouter(repository: CartRepository = new CartRepository()): Router {
  const router = Router();
  const controller = createCartController(new CartService(repository));

  router.get('/store/cart', controller.getCart);
  router.post('/store/cart', controller.addItem);
  router.put('/store/cart/:id', controller.setQuantity);
  router.delete('/store/cart/:id', controller.removeItem);

  router.post('/store/orders', controller.placeOrder);
  router.get('/store/orders', controller.listOrders);
  router.get('/store/notifications', controller.listNotifications);
  router.post('/store/notifications/read', controller.markNotificationsRead);

  router.get('/admin/store/orders', requireStorefrontAdmin, controller.listAllOrders);
  router.patch('/admin/store/orders/:id/status', requireStorefrontAdmin, controller.setOrderStatus);
  router.patch('/admin/store/orders/:id/courier', requireStorefrontAdmin, controller.setOrderCourier);
  router.get('/admin/store/couriers', requireStorefrontAdmin, controller.listCouriers);
  router.post('/admin/store/couriers', requireStorefrontAdmin, controller.createCourier);
  router.patch('/admin/store/couriers/:id', requireStorefrontAdmin, controller.setCourierActive);
  router.delete('/admin/store/couriers/:id', requireStorefrontAdmin, controller.deleteCourier);

  // the courier's own page and calls: protected by the secret in the personal link, not by the admin token
  router.get('/courier', (_req, res) => {
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'self'"
    );
    res.type('html').send(COURIER_PAGE);
  });
  router.get('/courier/orders', controller.courierOrders);
  router.post('/courier/orders/:id/status', controller.courierSetStatus);
  router.post('/courier/location', controller.courierSetLocation);

  router.get('/admin/store/cart', requireStorefrontAdmin, controller.listAll);
  router.delete('/admin/store/cart/:id', requireStorefrontAdmin, controller.adminRemove);

  return router;
}
