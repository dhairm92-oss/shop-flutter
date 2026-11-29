import { Request, Response, NextFunction } from 'express';
import {
  CatalogService,
  validateCategoryInput,
  validateCreateProduct,
  validateUpdateProduct
} from './catalog.service';

function readIdParam(req: Request): string {
  const raw = req.params.id;
  return typeof raw === 'string' ? raw : Array.isArray(raw) ? raw[0] : '';
}

/** Maps service errors that carry a known status code to a JSON response; returns false when not handled. */
function respondToCategoryError(err: unknown, res: Response): boolean {
  const statusCode = (err as { statusCode?: number }).statusCode;
  if (statusCode === 404) {
    res.status(404).json({ error: 'Not Found', message: (err as Error).message });
    return true;
  }
  if (statusCode === 409) {
    res.status(409).json({ error: 'Conflict', message: (err as Error).message });
    return true;
  }
  return false;
}

export class CatalogController {
  public static async getCategories(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const categories = await CatalogService.getAllCategories();
      res.status(200).json({ categories });
    } catch (err) {
      next(err);
    }
  }

  public static async createCategory(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { nameAr, nameEn, slug } = req.body;
      if (!nameAr || typeof nameAr !== 'string' || !nameEn || typeof nameEn !== 'string' || !slug || typeof slug !== 'string') {
        res.status(400).json({ error: 'Validation Error', message: 'Arabic name, English name, and slug are required' });
        return;
      }

      const category = await CatalogService.createCategory({ nameAr, nameEn, slug });
      res.status(201).json({ message: 'Category created successfully', category });
    } catch (err: unknown) {
      if (!respondToCategoryError(err, res)) next(err);
    }
  }

  public static async updateCategory(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const validation = validateCategoryInput(req.body);
      if (!validation.ok) {
        res.status(400).json({ error: 'Validation Error', message: validation.message, fields: validation.fields });
        return;
      }

      const category = await CatalogService.updateCategory(readIdParam(req), validation.value);
      res.status(200).json({ message: 'Category updated successfully', category });
    } catch (err: unknown) {
      if (!respondToCategoryError(err, res)) next(err);
    }
  }

  public static async deleteCategory(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await CatalogService.deleteCategory(readIdParam(req));
      res.status(204).send();
    } catch (err: unknown) {
      if (!respondToCategoryError(err, res)) next(err);
    }
  }

  public static async getProducts(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { categoryId, search, minPrice, maxPrice, sortBy } = req.query;

      const filters: Parameters<typeof CatalogService.getProducts>[0] = {};
      if (categoryId && typeof categoryId === 'string') {
        filters.categoryId = categoryId;
      }
      if (search && typeof search === 'string') {
        filters.search = search;
      }
      if (minPrice && typeof minPrice === 'string') {
        filters.minPrice = Number(minPrice);
      }
      if (maxPrice && typeof maxPrice === 'string') {
        filters.maxPrice = Number(maxPrice);
      }
      if (sortBy && (sortBy === 'price_asc' || sortBy === 'price_desc' || sortBy === 'newest')) {
        filters.sortBy = sortBy;
      }

      const products = await CatalogService.getProducts(filters);
      res.status(200).json({ products });
    } catch (err) {
      next(err);
    }
  }

  public static async getProductById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const product = await CatalogService.getProductById(readIdParam(req));
      if (!product) {
        res.status(404).json({ error: 'Not Found', message: 'Product not found' });
        return;
      }
      res.status(200).json({ product });
    } catch (err) {
      next(err);
    }
  }

  public static async createProduct(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const validation = validateCreateProduct(req.body);
      if (!validation.ok) {
        res.status(400).json({ error: 'Validation Error', message: validation.message, fields: validation.fields });
        return;
      }

      const product = await CatalogService.createProduct(validation.value);
      res.status(201).json({ message: 'Product created successfully', product });
    } catch (err: unknown) {
      const statusCode = (err as { statusCode?: number }).statusCode || 500;
      if (statusCode === 404) {
        res.status(404).json({ error: 'Not Found', message: (err as Error).message });
        return;
      }
      next(err);
    }
  }

  public static async updateProduct(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const validation = validateUpdateProduct(req.body);
      if (!validation.ok) {
        res.status(400).json({ error: 'Validation Error', message: validation.message, fields: validation.fields });
        return;
      }

      const product = await CatalogService.updateProduct(readIdParam(req), validation.value);
      res.status(200).json({ message: 'Product updated successfully', product });
    } catch (err: unknown) {
      const statusCode = (err as { statusCode?: number }).statusCode || 500;
      if (statusCode === 404) {
        res.status(404).json({ error: 'Not Found', message: (err as Error).message });
        return;
      }
      next(err);
    }
  }

  public static async deleteProduct(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await CatalogService.deleteProduct(readIdParam(req));
      res.status(200).json({ message: 'Product deleted successfully' });
    } catch (err: unknown) {
      const statusCode = (err as { statusCode?: number }).statusCode || 500;
      if (statusCode === 404) {
        res.status(404).json({ error: 'Not Found', message: (err as Error).message });
        return;
      }
      next(err);
    }
  }
}
