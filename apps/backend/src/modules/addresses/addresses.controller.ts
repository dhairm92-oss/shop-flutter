import { Request, RequestHandler, Response } from 'express';
import { StorefrontError } from '../storefront/storefront.service';
import { AddressesService } from './addresses.service';

type Handler = (req: Request, res: Response) => Promise<void>;

function single(value: unknown): string | undefined {
  if (Array.isArray(value)) return typeof value[0] === 'string' ? value[0] : undefined;
  return typeof value === 'string' ? value : undefined;
}

function body(req: Request): Record<string, unknown> {
  return req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
}

function send(res: Response, data: unknown, status = 200): void {
  res.status(status).json({ data });
}

/** Every call is an awaited Prisma query, so nothing still runs after the response is sent. */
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

export function createAddressesController(service: AddressesService) {
  const device = (req: Request) => single(req.headers['x-device-id']);
  const id = (req: Request) => single(req.params.id) ?? '';

  return {
    list: handle(async (req, res) => {
      send(res, await service.list(device(req)));
    }),

    create: handle(async (req, res) => {
      send(res, await service.create(device(req), body(req)), 201);
    }),

    setDefault: handle(async (req, res) => {
      send(res, await service.setDefault(device(req), id(req)));
    }),

    remove: handle(async (req, res) => {
      send(res, await service.remove(device(req), id(req)));
    }),

    listAll: handle(async (_req, res) => {
      send(res, await service.listAll());
    }),

    adminRemove: handle(async (req, res) => {
      send(res, await service.adminRemove(id(req)));
    })
  };
}
