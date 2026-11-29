import { Router } from 'express';
import { requireStorefrontAdmin } from '../storefront/storefront.controller';
import { createAddressesController } from './addresses.controller';
import { AddressesRepository } from './addresses.repository';
import { AddressesService } from './addresses.service';

/** Built on demand so importing the module never opens the database. */
export function createAddressesRouter(repository: AddressesRepository = new AddressesRepository()): Router {
  const router = Router();
  const controller = createAddressesController(new AddressesService(repository));

  router.get('/store/addresses', controller.list);
  router.post('/store/addresses', controller.create);
  router.post('/store/addresses/:id/default', controller.setDefault);
  router.delete('/store/addresses/:id', controller.remove);

  router.get('/admin/store/addresses', requireStorefrontAdmin, controller.listAll);
  router.delete('/admin/store/addresses/:id', requireStorefrontAdmin, controller.adminRemove);

  return router;
}
