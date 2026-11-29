import { Router } from 'express';
import { CatalogController } from './catalog.controller';
import { authenticateUser, requireAdmin } from '../../core/auth.middleware';

export const catalogRouter = Router();

// Public categories & products routes
catalogRouter.get('/categories', CatalogController.getCategories);
catalogRouter.get('/products', CatalogController.getProducts);
catalogRouter.get('/products/:id', CatalogController.getProductById);

// Admin management routes (payloads are validated in the controller, returning 400 on invalid input)
catalogRouter.post('/categories', authenticateUser, requireAdmin, CatalogController.createCategory);
catalogRouter.put('/categories/:id', authenticateUser, requireAdmin, CatalogController.updateCategory);
catalogRouter.delete('/categories/:id', authenticateUser, requireAdmin, CatalogController.deleteCategory);
catalogRouter.post('/products', authenticateUser, requireAdmin, CatalogController.createProduct);
catalogRouter.put('/products/:id', authenticateUser, requireAdmin, CatalogController.updateProduct);
catalogRouter.delete('/products/:id', authenticateUser, requireAdmin, CatalogController.deleteProduct);
