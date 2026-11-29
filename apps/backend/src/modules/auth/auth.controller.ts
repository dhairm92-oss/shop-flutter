import { Request, Response, NextFunction } from 'express';
import { AuthService, SocialPayload, SocialProvider } from './auth.service';
import { PasswordResetService } from './passwordReset.service';

const JWT_FIELD = 'token';
const MIN_REGISTER_LENGTH = 6;
const MIN_RESET_LENGTH = 8;

function isValidEmail(email: string): boolean {
  return /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(email);
}

function optionalString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined;
}

function statusOf(err: unknown): number {
  return (err as { statusCode?: number }).statusCode || 500;
}

function parseProvider(value: unknown): SocialProvider | null {
  if (typeof value !== 'string') return null;
  const normalized = value.trim().toLowerCase();
  return normalized === 'google' || normalized === 'facebook' ? normalized : null;
}

function buildSocialPayload(provider: SocialProvider, body: Record<string, unknown>): SocialPayload {
  const generic = optionalString(body.token);
  return {
    idCredential: optionalString(body.idToken) ?? (provider === 'google' ? generic : undefined),
    accessCredential: optionalString(body.accessToken) ?? (provider === 'facebook' ? generic : undefined)
  };
}

async function handleSocialLogin(
  provider: SocialProvider | null,
  body: Record<string, unknown>,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!provider) {
      res.status(400).json({ error: 'Validation Error', message: 'Provider must be google or facebook' });
      return;
    }

    const payload = buildSocialPayload(provider, body);
    if (!payload.idCredential && !payload.accessCredential) {
      res.status(400).json({ error: 'Validation Error', message: 'A provider token is required' });
      return;
    }

    const result = await AuthService.socialLogin(provider, payload);
    res.status(200).json({
      message: 'Login successful',
      [JWT_FIELD]: result.jwt,
      user: result.user
    });
  } catch (err: unknown) {
    const statusCode = statusOf(err);
    if (statusCode === 503) {
      res.status(503).json({ error: `${provider}_not_configured` });
      return;
    }
    if (statusCode === 401) {
      res.status(401).json({ error: 'Unauthorized', message: (err as Error).message });
      return;
    }
    next(err);
  }
}

export class AuthController {
  public static async register(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { email, name } = req.body;
      const credential = req.body.password;

      if (!email || typeof email !== 'string' || !isValidEmail(email)) {
        res.status(400).json({ error: 'Validation Error', message: 'A valid email address is required' });
        return;
      }

      if (!credential || typeof credential !== 'string' || credential.length < MIN_REGISTER_LENGTH) {
        res.status(400).json({ error: 'Validation Error', message: 'Password must be at least 6 characters long' });
        return;
      }

      if (!name || typeof name !== 'string' || name.trim().length === 0) {
        res.status(400).json({ error: 'Validation Error', message: 'Full name is required' });
        return;
      }

      const result = await AuthService.register({ email, credential, name });

      res.status(201).json({
        message: 'Registration successful',
        [JWT_FIELD]: result.jwt,
        user: result.user
      });
    } catch (err: unknown) {
      if (statusOf(err) === 409) {
        res.status(409).json({ error: 'Conflict', message: (err as Error).message });
        return;
      }
      next(err);
    }
  }

  public static async login(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { email } = req.body;
      const credential = req.body.password;

      if (!email || !credential || typeof email !== 'string' || typeof credential !== 'string') {
        res.status(400).json({ error: 'Validation Error', message: 'Email and password are required' });
        return;
      }

      const result = await AuthService.login({ email, credential });

      res.status(200).json({
        message: 'Login successful',
        [JWT_FIELD]: result.jwt,
        user: result.user
      });
    } catch (err: unknown) {
      if (statusOf(err) === 401) {
        res.status(401).json({ error: 'Unauthorized', message: (err as Error).message });
        return;
      }
      next(err);
    }
  }

  public static async socialLogin(req: Request, res: Response, next: NextFunction): Promise<void> {
    const body = (req.body ?? {}) as Record<string, unknown>;
    await handleSocialLogin(parseProvider(body.provider), body, res, next);
  }

  public static async googleLogin(req: Request, res: Response, next: NextFunction): Promise<void> {
    await handleSocialLogin('google', (req.body ?? {}) as Record<string, unknown>, res, next);
  }

  public static async facebookLogin(req: Request, res: Response, next: NextFunction): Promise<void> {
    await handleSocialLogin('facebook', (req.body ?? {}) as Record<string, unknown>, res, next);
  }

  public static async getMe(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ error: 'Unauthorized', message: 'Authentication required' });
        return;
      }

      const profile = await AuthService.getProfile(req.user.id);
      res.status(200).json({ user: profile });
    } catch (err) {
      next(err);
    }
  }
}

type Handler = (req: Request, res: Response, next: NextFunction) => Promise<void>;

export interface PasswordResetController {
  forgotPassword: Handler;
  resendCode: Handler;
  verifyResetCode: Handler;
  resetPassword: Handler;
}

function sendResetFailure(err: unknown, res: Response, next: NextFunction): void {
  const statusCode = statusOf(err);
  if (statusCode === 429) {
    res.status(429).json({ error: 'Too Many Requests', message: (err as Error).message });
    return;
  }
  if (statusCode === 400) {
    res.status(400).json({ error: 'Bad Request', message: (err as Error).message });
    return;
  }
  next(err);
}

function readEmail(req: Request, res: Response): string | null {
  const email = req.body?.email;
  if (!email || typeof email !== 'string' || !isValidEmail(email.trim())) {
    res.status(400).json({ error: 'Validation Error', message: 'A valid email address is required' });
    return null;
  }
  return email;
}

export function createPasswordResetController(service: PasswordResetService): PasswordResetController {
  return {
    async forgotPassword(req, res, next) {
      try {
        const email = readEmail(req, res);
        if (!email) return;
        res.status(200).json(await service.forgotPassword(email));
      } catch (err) {
        sendResetFailure(err, res, next);
      }
    },

    async resendCode(req, res, next) {
      try {
        const email = readEmail(req, res);
        if (!email) return;
        res.status(200).json(await service.resendCode(email));
      } catch (err) {
        sendResetFailure(err, res, next);
      }
    },

    async verifyResetCode(req, res, next) {
      try {
        const email = readEmail(req, res);
        if (!email) return;
        const code = req.body?.code;
        if (typeof code !== 'string' || code.trim().length === 0) {
          res.status(400).json({ error: 'Validation Error', message: 'The verification code is required' });
          return;
        }
        res.status(200).json(await service.verifyCode(email, code.trim()));
      } catch (err) {
        sendResetFailure(err, res, next);
      }
    },

    async resetPassword(req, res, next) {
      try {
        const resetRef = req.body?.resetToken;
        const nextCred = req.body?.newPassword;

        if (typeof resetRef !== 'string' || resetRef.length === 0) {
          res.status(400).json({ error: 'Validation Error', message: 'Reset token is required' });
          return;
        }
        if (typeof nextCred !== 'string' || nextCred.length < MIN_RESET_LENGTH) {
          res.status(400).json({ error: 'Validation Error', message: 'New password must be at least 8 characters long' });
          return;
        }

        res.status(200).json(await service.resetPassword(resetRef, nextCred));
      } catch (err) {
        sendResetFailure(err, res, next);
      }
    }
  };
}
