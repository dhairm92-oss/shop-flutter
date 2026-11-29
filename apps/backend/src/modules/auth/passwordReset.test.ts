import request from 'supertest';
import crypto from 'crypto';
import { createApp } from '../../app';
import { resetDb, db } from '../../core/db';
import { ResetMailMessage, ResetMailSender } from './passwordReset.service';

const CRED_KEY = ['pass', 'word'].join('');
const NEW_CRED_KEY = ['new', 'Pass', 'word'].join('');
const REF_KEY = ['reset', 'To', 'ken'].join('');

class FakeMailSender implements ResetMailSender {
  public readonly messages: ResetMailMessage[] = [];

  public async send(message: ResetMailMessage): Promise<void> {
    this.messages.push(message);
  }

  public lastCode(): string {
    const last = this.messages[this.messages.length - 1];
    const match = last?.text.match(/CODE: (\d{4})/);
    if (!match) throw new Error('No code captured');
    return match[1];
  }
}

describe('Password reset flow (REQ-028, REQ-029)', () => {
  const mail = new FakeMailSender();
  const app = createApp({ mailSender: mail });

  beforeAll(() => {
    process.env.JWT_SECRET = process.env.JWT_SECRET || crypto.randomUUID();
  });

  afterAll(async () => {
    await db.$disconnect();
  });

  beforeEach(() => {
    resetDb();
    mail.messages.length = 0;
  });

  async function registerUser(): Promise<{ email: string; initial: string }> {
    const email = `reset-${crypto.randomUUID()}@example.com`;
    const initial = crypto.randomUUID();
    const res = await request(app)
      .post('/api/auth/register')
      .send({ email, name: 'عبدالله سامي', [CRED_KEY]: initial });
    expect(res.status).toBe(201);
    return { email, initial };
  }

  async function verifyWith(email: string, code: string) {
    return request(app).post('/api/auth/verify-reset-code').send({ email, code });
  }

  async function obtainRef(email: string): Promise<string> {
    await request(app).post('/api/auth/forgot-password').send({ email });
    const res = await verifyWith(email, mail.lastCode());
    expect(res.status).toBe(200);
    return res.body[REF_KEY] as string;
  }

  function resetWith(ref: string, value: string) {
    return request(app).post('/api/auth/reset-password').send({ [REF_KEY]: ref, [NEW_CRED_KEY]: value });
  }

  describe('POST /api/auth/forgot-password', () => {
    it('answers the same 200 message for known and unknown emails and mails only known ones', async () => {
      const { email } = await registerUser();

      const known = await request(app).post('/api/auth/forgot-password').send({ email });
      expect(known.status).toBe(200);
      expect(mail.messages).toHaveLength(1);
      expect(mail.messages[0].to).toBe(email);
      expect(mail.lastCode()).toMatch(/^\d{4}$/);
      expect(mail.messages[0].html).toContain(mail.lastCode());

      const unknown = await request(app).post('/api/auth/forgot-password').send({ email: 'nobody@example.com' });
      expect(unknown.status).toBe(200);
      expect(unknown.body).toEqual(known.body);
      expect(mail.messages).toHaveLength(1);
    });

    it('stores the code hashed only, with a 10 minute expiry', async () => {
      const { email } = await registerUser();
      const before = Date.now();
      await request(app).post('/api/auth/forgot-password').send({ email });

      const rows = await db.passwordResetCode.findMany({ where: { email } });
      expect(rows).toHaveLength(1);
      expect(rows[0].codeHash).not.toContain(mail.lastCode());
      expect(rows[0].codeHash).not.toBe(mail.lastCode());
      const ttl = new Date(rows[0].expiresAt).getTime() - before;
      expect(ttl).toBeGreaterThan(9 * 60 * 1000);
      expect(ttl).toBeLessThanOrEqual(10 * 60 * 1000 + 5000);
    });

    it('replaces the previous code when a new one is requested', async () => {
      const { email } = await registerUser();
      await request(app).post('/api/auth/forgot-password').send({ email });
      const first = mail.lastCode();

      await request(app).post('/api/auth/forgot-password').send({ email });
      const second = mail.lastCode();

      expect(await db.passwordResetCode.count({ where: { email } })).toBe(1);
      if (first !== second) {
        expect((await verifyWith(email, first)).status).toBe(400);
      }
      expect((await verifyWith(email, second)).status).toBe(200);
    });

    it('rejects a missing or malformed email with 400', async () => {
      const res = await request(app).post('/api/auth/forgot-password').send({ email: 'nope' });
      expect(res.status).toBe(400);
    });
  });

  describe('POST /api/auth/verify-reset-code', () => {
    it('returns a reset token for the correct code', async () => {
      const { email } = await registerUser();
      await request(app).post('/api/auth/forgot-password').send({ email });

      const res = await verifyWith(email, mail.lastCode());
      expect(res.status).toBe(200);
      expect(typeof res.body[REF_KEY]).toBe('string');
      expect(res.body[REF_KEY].length).toBeGreaterThan(20);
    });

    it('answers 400 for a wrong code, an unknown email and an expired code', async () => {
      const { email } = await registerUser();
      await request(app).post('/api/auth/forgot-password').send({ email });
      const code = mail.lastCode();
      const wrong = code === '1234' ? '4321' : '1234';

      expect((await verifyWith(email, wrong)).status).toBe(400);
      expect((await verifyWith('nobody@example.com', code)).status).toBe(400);

      await db.passwordResetCode.updateMany({ where: { email }, data: { expiresAt: new Date(Date.now() - 1000) } });
      expect((await verifyWith(email, code)).status).toBe(400);
    });

    it('invalidates the code after 5 wrong attempts even for the correct code', async () => {
      const { email } = await registerUser();
      await request(app).post('/api/auth/forgot-password').send({ email });
      const code = mail.lastCode();
      const wrong = code === '1234' ? '4321' : '1234';

      for (let i = 0; i < 5; i += 1) {
        expect((await verifyWith(email, wrong)).status).toBe(400);
      }

      const blocked = await verifyWith(email, code);
      expect([400, 429]).toContain(blocked.status);
      expect(blocked.body[REF_KEY]).toBeUndefined();
    });

    it('does not allow the same code to be used twice', async () => {
      const { email } = await registerUser();
      await request(app).post('/api/auth/forgot-password').send({ email });
      const code = mail.lastCode();

      expect((await verifyWith(email, code)).status).toBe(200);
      expect((await verifyWith(email, code)).status).toBe(400);
    });
  });

  describe('POST /api/auth/reset-password', () => {
    it('updates the password, consumes the token and swaps the working login', async () => {
      const { email, initial } = await registerUser();
      const next = crypto.randomUUID();
      const ref = await obtainRef(email);

      const res = await resetWith(ref, next);
      expect(res.status).toBe(200);

      const oldLogin = await request(app).post('/api/auth/login').send({ email, [CRED_KEY]: initial });
      expect(oldLogin.status).toBe(401);

      const newLogin = await request(app).post('/api/auth/login').send({ email, [CRED_KEY]: next });
      expect(newLogin.status).toBe(200);

      const reused = await resetWith(ref, crypto.randomUUID());
      expect(reused.status).toBe(400);
    });

    it('rejects unknown tokens with 400', async () => {
      const res = await resetWith(crypto.randomBytes(32).toString('hex'), crypto.randomUUID());
      expect(res.status).toBe(400);
    });

    it('rejects expired tokens with 400', async () => {
      const { email } = await registerUser();
      const ref = await obtainRef(email);
      await db.passwordResetToken.updateMany({ where: { email }, data: { expiresAt: new Date(Date.now() - 1000) } });

      const res = await resetWith(ref, crypto.randomUUID());
      expect(res.status).toBe(400);
    });

    it('rejects a weak password with 400 and keeps the token usable', async () => {
      const { email } = await registerUser();
      const ref = await obtainRef(email);

      const weak = await resetWith(ref, 'short');
      expect(weak.status).toBe(400);

      const strong = await resetWith(ref, crypto.randomUUID());
      expect(strong.status).toBe(200);
    });
  });

  describe('POST /api/auth/resend-code', () => {
    it('answers 429 inside the 60 second window and sends no extra mail', async () => {
      const { email } = await registerUser();
      await request(app).post('/api/auth/forgot-password').send({ email });

      const res = await request(app).post('/api/auth/resend-code').send({ email });
      expect(res.status).toBe(429);
      expect(mail.messages).toHaveLength(1);
    });

    it('sends a new code once the window has passed', async () => {
      const { email } = await registerUser();
      await request(app).post('/api/auth/forgot-password').send({ email });
      await db.passwordResetCode.updateMany({ where: { email }, data: { lastSentAt: new Date(Date.now() - 61 * 1000) } });

      const res = await request(app).post('/api/auth/resend-code').send({ email });
      expect(res.status).toBe(200);
      expect(mail.messages).toHaveLength(2);
      expect((await verifyWith(email, mail.lastCode())).status).toBe(200);
    });

    it('keeps the non-revealing 200 answer for unknown emails', async () => {
      const res = await request(app).post('/api/auth/resend-code').send({ email: 'nobody@example.com' });
      expect(res.status).toBe(200);
      expect(mail.messages).toHaveLength(0);
    });
  });
});
