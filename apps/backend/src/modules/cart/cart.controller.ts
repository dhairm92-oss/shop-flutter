import { Request, RequestHandler, Response } from 'express';
import { StorefrontError } from '../storefront/storefront.service';
import { CartService } from './cart.service';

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

/** Every cart call is an awaited Prisma query, so nothing still runs after the response is sent. */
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

export function createCartController(service: CartService) {
  const device = (req: Request) => single(req.headers['x-device-id']);

  return {
    getCart: handle(async (req, res) => {
      send(res, await service.getCart(device(req)));
    }),

    addItem: handle(async (req, res) => {
      const input = body(req);
      send(res, await service.addItem(device(req), input.itemId, input.size, input.quantity), 201);
    }),

    setQuantity: handle(async (req, res) => {
      send(res, await service.setQuantity(device(req), single(req.params.id) ?? '', body(req).quantity));
    }),

    removeItem: handle(async (req, res) => {
      send(res, await service.removeItem(device(req), single(req.params.id) ?? ''));
    }),

    placeOrder: handle(async (req, res) => {
      send(res, await service.placeOrder(device(req), body(req).paymentMethod, body(req).address), 201);
    }),

    listOrders: handle(async (req, res) => {
      send(res, await service.listOrders(device(req)));
    }),

    listAllOrders: handle(async (_req, res) => {
      send(res, await service.listAllOrders());
    }),

    listNotifications: handle(async (req, res) => {
      send(res, await service.listNotifications(device(req)));
    }),

    markNotificationsRead: handle(async (req, res) => {
      send(res, await service.markNotificationsRead(device(req)));
    }),

    setOrderStatus: handle(async (req, res) => {
      send(res, await service.setOrderStatus(single(req.params.id) ?? '', body(req).status));
    }),

    setOrderCourier: handle(async (req, res) => {
      const input = body(req);
      send(res, await service.setOrderCourier(single(req.params.id) ?? '', input.name, input.phone));
    }),

    listCouriers: handle(async (_req, res) => {
      send(res, await service.listCouriers());
    }),

    createCourier: handle(async (req, res) => {
      send(res, await service.createCourier(body(req).name, body(req).phone), 201);
    }),

    setCourierActive: handle(async (req, res) => {
      send(res, await service.setCourierActive(single(req.params.id) ?? '', body(req).active));
    }),

    deleteCourier: handle(async (req, res) => {
      send(res, await service.deleteCourier(single(req.params.id) ?? ''));
    }),

    courierOrders: handle(async (req, res) => {
      send(res, await service.courierOrders(single(req.headers['x-courier-token'])));
    }),

    courierSetStatus: handle(async (req, res) => {
      send(res, await service.courierSetStatus(single(req.headers['x-courier-token']), single(req.params.id) ?? '', body(req).status));
    }),

    courierSetLocation: handle(async (req, res) => {
      send(res, await service.courierSetLocation(single(req.headers['x-courier-token']), body(req).lat, body(req).lng));
    }),

    listAll: handle(async (_req, res) => {
      send(res, await service.listAll());
    }),

    adminRemove: handle(async (req, res) => {
      send(res, await service.adminRemove(single(req.params.id) ?? ''));
    })
  };
}
