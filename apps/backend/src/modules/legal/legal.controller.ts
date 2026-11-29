import crypto from 'crypto';
import { Request, Response, NextFunction } from 'express';
import { db } from '../../core/db';
import { verifyJwt } from '../../core/auth.middleware';
import { LegalService } from './legal.service';

function paramValue(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? '';
  return value ?? '';
}

function sameSecret(candidate: string, secret: string): boolean {
  const left = Buffer.from(candidate);
  const right = Buffer.from(secret);
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

async function isAdminJwt(rawToken: string): Promise<boolean> {
  const payload = verifyJwt(rawToken);
  if (!payload || !payload.userId) return false;
  const user = await db.user.findUnique({ where: { id: payload.userId } });
  return !!user && user.role === 'ADMIN';
}

async function hasAdminAccess(req: Request): Promise<boolean> {
  const header = req.headers['x-admin-token'];
  const adminToken = typeof header === 'string' ? header.trim() : '';
  if (adminToken) {
    const configured = process.env.ADMIN_PASSWORD;
    if (configured && sameSecret(adminToken, configured)) return true;
    if (await isAdminJwt(adminToken)) return true;
  }

  const authorization = req.headers.authorization;
  if (authorization && authorization.startsWith('Bearer ')) {
    return isAdminJwt(authorization.slice(7).trim());
  }
  return false;
}

export async function requireLegalAdmin(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (await hasAdminAccess(req)) {
      next();
      return;
    }
    res.status(401).json({ error: 'Unauthorized', message: 'Administrator access required' });
  } catch (err) {
    next(err);
  }
}

function respondWithError(err: unknown, res: Response, next: NextFunction): void {
  const statusCode = (err as { statusCode?: number }).statusCode;
  if (statusCode === 400 || statusCode === 404 || statusCode === 409) {
    res.status(statusCode).json({ error: (err as Error).message });
    return;
  }
  next(err);
}

export class LegalController {
  public static async listDocuments(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const documents = await LegalService.list();
      res.status(200).json({ documents });
    } catch (err) {
      respondWithError(err, res, next);
    }
  }

  public static async getDocument(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const document = await LegalService.getBySlug(paramValue(req.params.slug));
      res.status(200).json({ document });
    } catch (err) {
      respondWithError(err, res, next);
    }
  }

  public static async createDocument(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const document = await LegalService.create(req.body ?? {});
      res.status(201).json({ message: 'Legal document created', document });
    } catch (err) {
      respondWithError(err, res, next);
    }
  }

  public static async updateDocument(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const document = await LegalService.update(paramValue(req.params.id), req.body ?? {});
      res.status(200).json({ message: 'Legal document updated', document });
    } catch (err) {
      respondWithError(err, res, next);
    }
  }

  public static async deleteDocument(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await LegalService.remove(paramValue(req.params.id));
      res.status(200).json({ message: 'Legal document deleted' });
    } catch (err) {
      respondWithError(err, res, next);
    }
  }
}
