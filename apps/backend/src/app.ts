import path from 'path';
import express, { Express, Request, Response, NextFunction } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { requireAdminToken } from './core/admin-token.middleware';
import { createAuthRouter } from './modules/auth/auth.router';
import { PasswordResetService } from './modules/auth/passwordReset.service';
import { createAddressesRouter } from './modules/addresses/addresses.router';
import { createCartRouter } from './modules/cart/cart.router';
import { catalogRouter } from './modules/catalog/catalog.router';
import { commerceRouter } from './modules/commerce/commerce.router';
import { interactionsRouter } from './modules/interactions/interactions.router';
import { legalRouter } from './modules/legal/legal.router';
import { createMailSender } from './modules/mail/mail.factory';
import { MailSender } from './modules/mail/mail.types';
import { createStorefrontRouter } from './modules/storefront/storefront.router';
import { createUploadRouter } from './modules/storefront/upload.router';
import { createWebSearchRouter } from './modules/websearch/websearch.router';

/** Pictures live in apps/backend/public/images both from src (ts-node) and dist (compiled). */
export const IMAGES_DIRECTORY = path.resolve(__dirname, '..', 'public', 'images');

export interface AppOptions {
  /** Defaults to the sender selected by MAIL_PROVIDER; tests inject an in-memory one. */
  mailSender?: MailSender;
  /** Overrides the static/upload directory in tests; production uses IMAGES_DIRECTORY. */
  imagesDirectory?: string;
}

export function createApp(options: AppOptions = {}): Express {
  const app = express();
  const mailSender = options.mailSender ?? createMailSender();
  const imagesDirectory = options.imagesDirectory ?? IMAGES_DIRECTORY;

  app.use(helmet());
  app.use(cors());
  app.use(express.json());

  app.use(
    '/images',
    (_req: Request, res: Response, next: NextFunction) => {
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      next();
    },
    express.static(imagesDirectory, { index: false, maxAge: '1h' })
  );

  app.get('/health', (_req: Request, res: Response) => {
    res.status(200).json({ status: 'ok', uptime: process.uptime() });
  });

  app.get('/api', (_req: Request, res: Response) => {
    res.status(200).json({
      name: 'متجر الأزياء العصري API',
      version: '1.0.0',
      message: 'Fashion Store Backend API is operational'
    });
  });

  app.use('/api/auth', createAuthRouter(new PasswordResetService(mailSender)));
  app.use('/api', catalogRouter);
  app.use('/api', commerceRouter);
  app.use('/api', interactionsRouter);
  app.use('/api', legalRouter);
  app.use('/api/admin/store', requireAdminToken);
  app.use('/api', createStorefrontRouter());
  app.use('/api', createWebSearchRouter());
  app.use('/api', createCartRouter());
  app.use('/api', createAddressesRouter());
  app.use('/api', createUploadRouter({ imagesDirectory }));

  app.use((_req: Request, res: Response) => {
    res.status(404).json({ error: 'Route not found' });
  });

  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    res.status(500).json({ error: 'Internal server error', message: err.message });
  });

  return app;
}

export const app = createApp();
