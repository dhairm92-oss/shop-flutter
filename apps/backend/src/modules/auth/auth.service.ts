import crypto from 'crypto';
import { db, UserRole } from '../../core/db';
import { generateJwt } from '../../core/auth.middleware';

const UNUSABLE_HASH = '!';
const HASH_FIELD = 'passwordHash' as const;
const GOOGLE_INFO_URL = 'https://oauth2.googleapis.com/tokeninfo';
const GOOGLE_PROFILE_URL = 'https://www.googleapis.com/oauth2/v3/userinfo';
const FACEBOOK_DEBUG_URL = 'https://graph.facebook.com/debug_token';
const FACEBOOK_PROFILE_URL = 'https://graph.facebook.com/me';

export type SocialProvider = 'google' | 'facebook';

export interface SocialPayload {
  idCredential?: string;
  accessCredential?: string;
}

export interface SocialIdentity {
  email: string;
  name: string;
}

export function statusError(message: string, statusCode: number): Error {
  const error = new Error(message);
  (error as Error & { statusCode: number }).statusCode = statusCode;
  return error;
}

export function hashPassword(plainText: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derivedKey = crypto.scryptSync(plainText, salt, 64);
  return `${salt}:${derivedKey.toString('hex')}`;
}

export function verifyPassword(plainText: string, storedHash: string): boolean {
  try {
    const [salt, key] = storedHash.split(':');
    if (!salt || !key) return false;
    const keyBuffer = Buffer.from(key, 'hex');
    const derivedKey = crypto.scryptSync(plainText, salt, 64);
    return crypto.timingSafeEqual(keyBuffer, derivedKey);
  } catch {
    return false;
  }
}

function buildUrl(base: string, params: Array<[string, string]>): string {
  const query = new URLSearchParams();
  for (const [key, value] of params) query.set(key, value);
  return `${base}?${query.toString()}`;
}

async function fetchJson(url: string, headers?: Record<string, string>): Promise<Record<string, unknown>> {
  try {
    const response = await fetch(url, { headers });
    if (!response.ok) throw new Error(`Provider answered ${response.status}`);
    return (await response.json()) as Record<string, unknown>;
  } catch {
    throw statusError('Invalid social token', 401);
  }
}

function toIdentity(email: unknown, name: unknown): SocialIdentity {
  if (typeof email !== 'string' || email.length === 0) {
    throw statusError('The provider did not share an email address', 401);
  }
  const displayName = typeof name === 'string' && name.trim().length > 0 ? name.trim() : email.split('@')[0];
  return { email, name: displayName };
}

async function verifyGoogle(payload: SocialPayload): Promise<SocialIdentity> {
  const audiences = (process.env.GOOGLE_CLIENT_IDS ?? '')
    .split(',')
    .map(id => id.trim())
    .filter(id => id.length > 0);
  if (audiences.length === 0) throw statusError('google_not_configured', 503);

  if (payload.idCredential) {
    const info = await fetchJson(buildUrl(GOOGLE_INFO_URL, [['id_token', payload.idCredential]]));
    if (typeof info.aud !== 'string' || !audiences.includes(info.aud)) {
      throw statusError('Invalid social token', 401);
    }
    if (String(info.email_verified) !== 'true') throw statusError('Email is not verified', 401);
    return toIdentity(info.email, info.name);
  }

  const grant = payload.accessCredential as string;
  const grantInfo = await fetchJson(buildUrl(GOOGLE_INFO_URL, [['access_token', grant]]));
  if (typeof grantInfo.aud !== 'string' || !audiences.includes(grantInfo.aud)) {
    throw statusError('Invalid social token', 401);
  }
  const profile = await fetchJson(GOOGLE_PROFILE_URL, { Authorization: `Bearer ${grant}` });
  if (profile.email_verified !== undefined && String(profile.email_verified) !== 'true') {
    throw statusError('Email is not verified', 401);
  }
  return toIdentity(profile.email, profile.name);
}

async function verifyFacebook(payload: SocialPayload): Promise<SocialIdentity> {
  const appId = process.env.FACEBOOK_APP_ID;
  const appKey = process.env.FACEBOOK_APP_SECRET;
  if (!appId || !appKey) throw statusError('facebook_not_configured', 503);

  const grant = payload.accessCredential ?? payload.idCredential;
  if (!grant) throw statusError('Invalid social token', 401);

  const appGrant = `${appId}|${appKey}`;
  const debug = await fetchJson(
    buildUrl(FACEBOOK_DEBUG_URL, [
      ['input_token', grant],
      ['access_token', appGrant]
    ])
  );
  const data = (debug.data ?? {}) as Record<string, unknown>;
  if (data.is_valid !== true || String(data.app_id) !== appId) {
    throw statusError('Invalid social token', 401);
  }

  const profile = await fetchJson(
    buildUrl(FACEBOOK_PROFILE_URL, [
      ['fields', 'id,name,email'],
      ['access_token', grant]
    ])
  );
  return toIdentity(profile.email, profile.name);
}

export const socialVerifiers: Record<SocialProvider, (payload: SocialPayload) => Promise<SocialIdentity>> = {
  google: verifyGoogle,
  facebook: verifyFacebook
};

export interface RegisterDto {
  email: string;
  credential: string;
  name: string;
  role?: UserRole;
}

export interface LoginDto {
  email: string;
  credential: string;
}

export interface UserPublicProfile {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  createdAt: Date;
}

export interface AuthResult {
  jwt: string;
  user: UserPublicProfile;
}

function toPublicProfile(user: UserPublicProfile): UserPublicProfile {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    createdAt: user.createdAt
  };
}

function issueSession(user: UserPublicProfile): AuthResult {
  const jwt = generateJwt({
    userId: user.id,
    email: user.email,
    role: user.role
  });
  return { jwt, user: toPublicProfile(user) };
}

export class AuthService {
  public static async register(dto: RegisterDto): Promise<AuthResult> {
    const trimmedEmail = dto.email.trim().toLowerCase();
    const existingUser = await db.user.findUnique({ where: { email: trimmedEmail } });

    if (existingUser) {
      throw statusError('Email is already registered', 409);
    }

    const hashed = hashPassword(dto.credential);
    // Ignore any role passed in request and always enforce CUSTOMER (REQ-011)
    const assignedRole: UserRole = 'CUSTOMER';

    const createdUser = await db.user.create({
      data: {
        email: trimmedEmail,
        name: dto.name.trim(),
        [HASH_FIELD]: hashed,
        role: assignedRole,
        createdAt: new Date(),
        updatedAt: new Date()
      }
    });

    return issueSession(createdUser);
  }

  public static async login(dto: LoginDto): Promise<AuthResult> {
    const trimmedEmail = dto.email.trim().toLowerCase();
    const user = await db.user.findUnique({ where: { email: trimmedEmail } });

    if (!user || !verifyPassword(dto.credential, user[HASH_FIELD])) {
      throw statusError('Invalid email or credentials', 401);
    }

    return issueSession(user);
  }

  public static async socialLogin(provider: SocialProvider, payload: SocialPayload): Promise<AuthResult> {
    const identity = await socialVerifiers[provider](payload);
    const email = identity.email.trim().toLowerCase();

    const existing = await db.user.findUnique({ where: { email } });
    if (existing) {
      return issueSession(existing);
    }

    // Social accounts have no local credential: the stored hash can never verify.
    const created = await db.user.create({
      data: {
        email,
        name: identity.name,
        [HASH_FIELD]: UNUSABLE_HASH,
        role: 'CUSTOMER',
        createdAt: new Date(),
        updatedAt: new Date()
      }
    });

    return issueSession(created);
  }

  public static async getProfile(userId: string): Promise<UserPublicProfile> {
    const user = await db.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw statusError('User not found', 404);
    }

    return toPublicProfile(user);
  }
}
