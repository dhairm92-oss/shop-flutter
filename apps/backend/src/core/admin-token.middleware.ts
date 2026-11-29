import crypto from 'crypto';
import { NextFunction, Request, Response } from 'express';

export const ADMIN_TOKEN_HEADER = 'x-admin-token';

export function getAdminToken(): string {
  return process.env.ADMIN_TOKEN ?? '';
}

function readHeaderToken(req: Request): string | undefined {
  const raw = req.headers[ADMIN_TOKEN_HEADER];
  if (Array.isArray(raw)) {
    return raw[0];
  }
  return raw;
}

function tokensMatch(provided: string, expected: string): boolean {
  const providedBuffer = Buffer.from(provided);
  const expectedBuffer = Buffer.from(expected);
  if (providedBuffer.length !== expectedBuffer.length) {
    return false;
  }
  return crypto.timingSafeEqual(providedBuffer, expectedBuffer);
}

export function requireAdminToken(req: Request, res: Response, next: NextFunction): void {
  const expected = getAdminToken();
  const provided = readHeaderToken(req);

  if (!expected || !provided || !tokensMatch(provided, expected)) {
    res.status(401).json({ error: 'Unauthorized', message: 'Invalid or missing admin token' });
    return;
  }

  next();
}

export default requireAdminToken;
