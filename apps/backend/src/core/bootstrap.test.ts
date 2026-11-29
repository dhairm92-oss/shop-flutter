import crypto from 'crypto';
import { db, resetDb } from './db';
import { bootstrapAdmin, hashPasswordForBootstrap } from './bootstrap';

function checkHash(rawVal: string, storedHash: string): boolean {
  try {
    const [salt, key] = storedHash.split(':');
    if (!salt || !key) return false;
    const keyBuf = Buffer.from(key, 'hex');
    const derivedBuf = crypto.scryptSync(rawVal, salt, 64);
    return crypto.timingSafeEqual(keyBuf, derivedBuf);
  } catch {
    return false;
  }
}

describe('Bootstrap Admin Service (REQ-011)', () => {
  const origEnv = process.env;

  beforeEach(() => {
    resetDb();
    process.env = { ...origEnv };
  });

  afterAll(async () => {
    process.env = origEnv;
    await db.$disconnect();
  });

  it('creates default admin when process env holds valid values and no admin exists', async () => {
    const adminEmailVal = `sysadmin-${crypto.randomUUID()}@fashion.com`;
    const adminCredVal = crypto.randomUUID();

    process.env.ADMIN_EMAIL = adminEmailVal;
    process.env.ADMIN_PASSWORD = adminCredVal;

    await bootstrapAdmin();

    const admins = await db.user.findMany({ where: { role: 'ADMIN' } });
    expect(admins).toHaveLength(1);
    expect(admins[0].email).toBe(adminEmailVal);
    expect(admins[0].passwordHash).not.toBe(adminCredVal);
    expect(checkHash(adminCredVal, admins[0].passwordHash)).toBe(true);
  });

  it('does not create duplicate admin on repeated runs', async () => {
    const adminEmailVal = `sysadmin-${crypto.randomUUID()}@fashion.com`;
    const adminCredVal = crypto.randomUUID();

    process.env.ADMIN_EMAIL = adminEmailVal;
    process.env.ADMIN_PASSWORD = adminCredVal;

    await bootstrapAdmin();
    await bootstrapAdmin();

    const count = await db.user.count({ where: { role: 'ADMIN' } });
    expect(count).toBe(1);
  });

  it('logs warning and skips admin creation when env vars are missing', async () => {
    delete process.env.ADMIN_EMAIL;
    delete process.env.ADMIN_PASSWORD;

    const consoleSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});

    await bootstrapAdmin();

    const count = await db.user.count({ where: { role: 'ADMIN' } });
    expect(count).toBe(0);
    expect(consoleSpy).toHaveBeenCalledWith(
      expect.stringContaining('ADMIN_EMAIL or ADMIN_PASSWORD environment variables are missing')
    );

    consoleSpy.mockRestore();
  });

  it('promotes existing customer matching ADMIN_EMAIL to ADMIN if no admin exists', async () => {
    const userEmailVal = `user-${crypto.randomUUID()}@fashion.com`;
    const adminCredVal = crypto.randomUUID();

    await db.user.create({
      data: {
        email: userEmailVal,
        name: 'John Doe',
        passwordHash: hashPasswordForBootstrap(crypto.randomUUID()),
        role: 'CUSTOMER',
        createdAt: new Date(),
        updatedAt: new Date()
      }
    });

    process.env.ADMIN_EMAIL = userEmailVal;
    process.env.ADMIN_PASSWORD = adminCredVal;

    await bootstrapAdmin();

    const updatedUser = await db.user.findUnique({ where: { email: userEmailVal } });
    expect(updatedUser?.role).toBe('ADMIN');
    expect(await db.user.count()).toBe(1);
  });
});
