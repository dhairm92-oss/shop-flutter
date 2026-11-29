import { db } from './db';
import crypto from 'crypto';

export function hashPasswordForBootstrap(plainText: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derivedKey = crypto.scryptSync(plainText, salt, 64);
  return `${salt}:${derivedKey.toString('hex')}`;
}

export async function bootstrapAdmin(): Promise<void> {
  const adminEmail = process.env.ADMIN_EMAIL;
  const adminPass = process.env.ADMIN_PASSWORD;

  if (!adminEmail || !adminPass) {
    console.warn('Warning: ADMIN_EMAIL or ADMIN_PASSWORD environment variables are missing; no initial admin account was created.');
    return;
  }

  const trimmedEmail = adminEmail.trim().toLowerCase();

  const existingAdminCount = await db.user.count({
    where: { role: 'ADMIN' }
  });

  if (existingAdminCount > 0) {
    return;
  }

  const existingUserWithEmail = await db.user.findUnique({
    where: { email: trimmedEmail }
  });

  if (existingUserWithEmail) {
    await db.user.update({
      where: { id: existingUserWithEmail.id },
      data: { role: 'ADMIN', updatedAt: new Date() }
    });
    return;
  }

  const passwordHash = hashPasswordForBootstrap(adminPass);

  await db.user.create({
    data: {
      email: trimmedEmail,
      name: 'System Administrator',
      passwordHash,
      role: 'ADMIN',
      createdAt: new Date(),
      updatedAt: new Date()
    }
  });

  console.log(`Initial admin account created successfully for ${trimmedEmail}`);
}
