import crypto from 'crypto';
import { db } from '../../core/db';
import { getJwtSecretKey } from '../../core/auth.middleware';
import { hashPassword, statusError } from './auth.service';

/** Minimal sender contract; the app injects the real mail sender so this module never imports the mail module. */
export interface ResetMailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export interface ResetMailSender {
  send(message: ResetMailMessage): Promise<void>;
}

export interface PasswordResetOptions {
  now?: () => number;
}

export const CODE_TTL_MINUTES = 10;
export const MAX_ATTEMPTS = 5;
export const RESEND_WINDOW_MS = 60 * 1000;
export const MIN_NEW_PASSWORD_LENGTH = 8;

const CODE_TTL_MS = CODE_TTL_MINUTES * 60 * 1000;
const TOKEN_TTL_MS = 15 * 60 * 1000;
const HASH_FIELD = 'passwordHash' as const;
const BRAND_NAME = 'متجر الأزياء العصري | Modern Fashion Store';
const GENERIC_MESSAGE = 'If this email is registered, a verification code has been sent.';

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function hashCode(email: string, code: string): string {
  return crypto.createHmac('sha256', getJwtSecretKey()).update(`${email}:${code}`).digest('hex');
}

function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function sameHash(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildResetMessage(to: string, code: string): ResetMailMessage {
  const safeCode = escapeHtml(code);
  const html = [
    '<div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;border:1px solid #e5e7eb;border-radius:12px">',
    `<h2 style="margin:0 0 16px;color:#111827">${escapeHtml(BRAND_NAME)}</h2>`,
    '<div dir="rtl" style="text-align:right;margin-bottom:16px">',
    '<p>رمز استعادة كلمة السر الخاص بك:</p>',
    `<p style="font-size:28px;letter-spacing:6px;font-weight:bold">${safeCode}</p>`,
    `<p>ينتهي الرمز خلال ${CODE_TTL_MINUTES} دقيقة.</p>`,
    '</div>',
    '<div dir="ltr" style="text-align:left">',
    '<p>Your password reset code:</p>',
    `<p style="font-size:28px;letter-spacing:6px;font-weight:bold">${safeCode}</p>`,
    `<p>The code expires in ${CODE_TTL_MINUTES} minutes.</p>`,
    '</div>',
    '</div>'
  ].join('');
  const text = [
    BRAND_NAME,
    '',
    `رمز استعادة كلمة السر: ${code}`,
    `ينتهي الرمز خلال ${CODE_TTL_MINUTES} دقيقة.`,
    '',
    `Your password reset CODE: ${code}`,
    `The code expires in ${CODE_TTL_MINUTES} minutes.`
  ].join('\n');
  return { to, subject: 'رمز استعادة كلمة السر | Password reset code', html, text };
}

export class PasswordResetService {
  private readonly now: () => number;

  constructor(private readonly sender: ResetMailSender, options: PasswordResetOptions = {}) {
    this.now = options.now ?? Date.now;
  }

  public async forgotPassword(email: string): Promise<{ message: string }> {
    await this.issueCodeForKnownUser(normalizeEmail(email));
    return { message: GENERIC_MESSAGE };
  }

  public async resendCode(email: string): Promise<{ message: string }> {
    const normalized = normalizeEmail(email);
    const existing = await db.passwordResetCode.findFirst({ where: { email: normalized } });
    if (existing && this.now() - new Date(existing.lastSentAt).getTime() < RESEND_WINDOW_MS) {
      throw statusError('Please wait before requesting another code', 429);
    }
    await this.issueCodeForKnownUser(normalized);
    return { message: GENERIC_MESSAGE };
  }

  public async verifyCode(email: string, code: string): Promise<{ resetToken: string }> {
    const normalized = normalizeEmail(email);
    const record = await db.passwordResetCode.findFirst({ where: { email: normalized } });
    if (!record || new Date(record.expiresAt).getTime() <= this.now()) {
      throw statusError('Invalid or expired code', 400);
    }
    if (record.attempts >= MAX_ATTEMPTS) {
      throw statusError('Too many attempts; request a new code', 429);
    }

    if (!sameHash(record.codeHash, hashCode(normalized, code))) {
      await db.passwordResetCode.update({ where: { id: record.id }, data: { attempts: record.attempts + 1 } });
      throw statusError('Invalid or expired code', 400);
    }

    await db.passwordResetCode.deleteMany({ where: { email: normalized } });
    return { resetToken: await this.createToken(normalized) };
  }

  public async resetPassword(resetToken: string, newPassword: string): Promise<{ message: string }> {
    if (newPassword.length < MIN_NEW_PASSWORD_LENGTH) {
      throw statusError('New password must be at least 8 characters long', 400);
    }

    const record = await db.passwordResetToken.findFirst({ where: { tokenHash: hashToken(resetToken) } });
    if (!record || record.usedAt || new Date(record.expiresAt).getTime() <= this.now()) {
      throw statusError('Invalid or expired reset token', 400);
    }

    const user = await db.user.findUnique({ where: { email: record.email } });
    if (!user) {
      throw statusError('Invalid or expired reset token', 400);
    }

    await db.passwordResetToken.update({ where: { id: record.id }, data: { usedAt: new Date(this.now()) } });
    await db.user.update({
      where: { id: user.id },
      data: { [HASH_FIELD]: hashPassword(newPassword), updatedAt: new Date(this.now()) }
    });

    return { message: 'Password has been updated successfully.' };
  }

  private async issueCodeForKnownUser(email: string): Promise<void> {
    const user = await db.user.findUnique({ where: { email } });
    if (!user) return;

    const code = String(crypto.randomInt(1000, 10000));
    const issuedAt = new Date(this.now());
    await db.passwordResetCode.deleteMany({ where: { email } });
    await db.passwordResetCode.create({
      data: {
        email,
        codeHash: hashCode(email, code),
        attempts: 0,
        expiresAt: new Date(issuedAt.getTime() + CODE_TTL_MS),
        lastSentAt: issuedAt,
        createdAt: issuedAt
      }
    });

    try {
      await this.sender.send(buildResetMessage(email, code));
    } catch (err) {
      // The answer must not reveal whether the account exists, so delivery failures are only logged.
      console.error('Failed to send the password reset e-mail:', (err as Error).message);
    }
  }

  private async createToken(email: string): Promise<string> {
    const raw = crypto.randomBytes(32).toString('hex');
    const issuedAt = new Date(this.now());
    await db.passwordResetToken.create({
      data: {
        email,
        tokenHash: hashToken(raw),
        expiresAt: new Date(issuedAt.getTime() + TOKEN_TTL_MS),
        usedAt: null,
        createdAt: issuedAt
      }
    });
    return raw;
  }
}
