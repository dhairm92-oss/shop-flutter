import { Router } from 'express';
import { StorefrontRepository } from './storefront.repository';
import { createStorefrontController, requireStorefrontAdmin } from './storefront.controller';

/** Built on demand so importing the module never opens the database. */
export function createStorefrontRouter(repository: StorefrontRepository = new StorefrontRepository()): Router {
  const router = Router();
  const controller = createStorefrontController(repository);

  router.get('/store/items', controller.listItems);
  router.get('/store/items/:id', controller.getItem);
  router.get('/store/items/:id/reviews', controller.listReviews);
  router.post('/store/items/:id/reviews', controller.addReview);
  router.get('/store/items/:id/sizes', controller.listItemSizes);
  router.get('/store/categories', controller.listCategories);
  router.get('/store/favorites', controller.listFavorites);
  router.post('/store/favorites/toggle', controller.toggleFavorite);

  router.post('/admin/store/items', requireStorefrontAdmin, controller.createItem);
  router.put('/admin/store/items/:id', requireStorefrontAdmin, controller.updateItem);
  router.delete('/admin/store/items/:id', requireStorefrontAdmin, controller.deleteItem);
  router.post('/admin/store/categories', requireStorefrontAdmin, controller.createCategory);
  router.put('/admin/store/categories/:id', requireStorefrontAdmin, controller.updateCategory);
  router.delete('/admin/store/categories/:id', requireStorefrontAdmin, controller.deleteCategory);
  router.get('/admin/store/favorites', requireStorefrontAdmin, controller.listAllFavorites);
  router.get('/admin/store/sizes', requireStorefrontAdmin, controller.listAllSizes);
  router.post('/admin/store/sizes', requireStorefrontAdmin, controller.createSize);
  router.post('/admin/store/items/:id/sizes', requireStorefrontAdmin, controller.createSize);
  router.put('/admin/store/sizes/:sizeId', requireStorefrontAdmin, controller.updateSize);
  router.delete('/admin/store/sizes/:sizeId', requireStorefrontAdmin, controller.deleteSize);

  return router;
}
