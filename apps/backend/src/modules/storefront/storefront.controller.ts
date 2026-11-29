import { NextFunction, Request, RequestHandler, Response } from 'express';
import { StorefrontRepository } from './storefront.repository';
import { StorefrontError, StorefrontService, isAdminAllowed } from './storefront.service';

type Handler = (req: Request, res: Response) => Promise<void>;

function single(value: unknown): string | undefined {
  if (Array.isArray(value)) return typeof value[0] === 'string' ? value[0] : undefined;
  return typeof value === 'string' ? value : undefined;
}

function param(req: Request, name: string): string {
  return single(req.params[name]) ?? '';
}

function body(req: Request): Record<string, unknown> {
  return req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
}

function device(req: Request): string | undefined {
  return single(req.headers['x-device-id']);
}

/** The item a new size belongs to: the :id path segment, or itemId in the JSON body. */
function sizeItemId(req: Request): string {
  const fromPath = param(req, 'id');
  if (fromPath) return fromPath;
  const fromBody = body(req).itemId;
  const itemId = typeof fromBody === 'string' ? fromBody.trim() : '';
  if (!itemId) throw new StorefrontError(400, 'itemId is required');
  return itemId;
}

function send(res: Response, data: unknown, status = 200): void {
  res.status(status).json({ data });
}

/**
 * Every storefront call is an awaited Prisma query: the handler waits for it before
 * answering, so no query is still running against the database after the response is sent.
 */
function handle(fn: Handler): RequestHandler {
  return (req, res) => {
    fn(req, res).catch((err: unknown) => {
      if (res.headersSent) return;
      if (err instanceof StorefrontError) {
        res.status(err.status).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: 'Internal server error' });
    });
  };
}

/** Size endpoints answer { error: CODE, message } so clients can tell NOT_FOUND from VALIDATION. */
function handleSizes(fn: Handler): RequestHandler {
  return (req, res) => {
    fn(req, res).catch((err: unknown) => {
      if (res.headersSent) return;
      if (err instanceof StorefrontError) {
        res.status(err.status).json({ error: err.code, message: err.message });
        return;
      }
      res.status(500).json({ error: 'INTERNAL', message: 'Internal server error' });
    });
  };
}

/** Admin guard: needs a matching x-admin-token, or a local caller when ADMIN_TOKEN is not configured. */
export function requireStorefrontAdmin(req: Request, res: Response, next: NextFunction): void {
  const provided = single(req.headers['x-admin-token']);
  const ip = req.ip ?? req.socket?.remoteAddress;
  if (!isAdminAllowed(provided, process.env.ADMIN_TOKEN, ip)) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  next();
}

export function createStorefrontController(repository: StorefrontRepository) {
  const service = new StorefrontService(repository);

  return {
    listItems: handle(async (req, res) => {
      send(res, await service.listItems({ q: single(req.query.q), category: single(req.query.category) }));
    }),

    getItem: handle(async (req, res) => {
      send(res, await service.getItem(param(req, 'id')));
    }),

    listCategories: handle(async (_req, res) => {
      send(res, await service.listCategories());
    }),

    listFavorites: handle(async (req, res) => {
      send(res, await service.listFavorites(device(req)));
    }),

    toggleFavorite: handle(async (req, res) => {
      send(res, await service.toggleFavorite(device(req), body(req).itemId));
    }),

    listReviews: handle(async (req, res) => {
      send(res, await service.listReviews(param(req, 'id')));
    }),

    addReview: handle(async (req, res) => {
      send(res, await service.addReview(param(req, 'id'), body(req), device(req)), 201);
    }),

    createItem: handle(async (req, res) => {
      send(res, await service.createItem(body(req)), 201);
    }),

    updateItem: handle(async (req, res) => {
      send(res, await service.updateItem(param(req, 'id'), body(req)));
    }),

    deleteItem: handle(async (req, res) => {
      const id = param(req, 'id');
      const removed = await service.getItem(id);
      await service.deleteItem(id);
      send(res, removed);
    }),

    createCategory: handle(async (req, res) => {
      send(res, await service.createCategory(body(req)), 201);
    }),

    updateCategory: handle(async (req, res) => {
      send(res, await service.updateCategory(param(req, 'id'), body(req)));
    }),

    deleteCategory: handle(async (req, res) => {
      const id = param(req, 'id');
      const removed = (await service.listCategories()).find(entry => entry.id === id);
      if (!removed) throw new StorefrontError(404, 'Category not found');
      await service.deleteCategory(id);
      send(res, removed);
    }),

    listAllFavorites: handle(async (_req, res) => {
      send(res, await service.listAllFavorites());
    }),

    listItemSizes: handleSizes(async (req, res) => {
      res.json({ sizes: await service.listItemSizes(param(req, 'id')) });
    }),

    listAllSizes: handleSizes(async (_req, res) => {
      res.json({ sizes: await service.listAllSizes() });
    }),

    createSize: handleSizes(async (req, res) => {
      res.status(201).json({ size: await service.createSize(sizeItemId(req), body(req)) });
    }),

    updateSize: handleSizes(async (req, res) => {
      res.json({ size: await service.updateSize(param(req, 'sizeId'), body(req)) });
    }),

    deleteSize: handleSizes(async (req, res) => {
      res.json({ size: await service.deleteSize(param(req, 'sizeId')) });
    })
  };
}
