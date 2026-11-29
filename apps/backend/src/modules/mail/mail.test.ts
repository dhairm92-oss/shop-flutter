import crypto from 'crypto';
import net from 'net';
import { ConsoleMailSender } from './console.sender';
import { createMailSender, ResendMailSender, sendResetEmail, SmtpMailSender } from './mail.factory';
import { buildResetEmail } from './mail.templates';
import { MailMessage, MailSender } from './mail.types';

class FakeMailSender implements MailSender {
  public readonly sent: MailMessage[] = [];

  public async send(message: MailMessage): Promise<void> {
    this.sent.push(message);
  }
}

const envOf = (...pairs: Array<[string, string]>): NodeJS.ProcessEnv => Object.fromEntries(pairs);

const message: MailMessage = {
  to: 'user@example.com',
  subject: 'Subject',
  html: '<p>Hello 4821</p>',
  text: 'Hello 4821'
};

describe('reset e-mail template', () => {
  it('contains the code and expiry in Arabic and English', () => {
    const content = buildResetEmail({ code: '4821', expiresInMinutes: 10 });
    expect(content.html).toContain('4821');
    expect(content.html).toContain('10');
    expect(content.html).toContain('dir="rtl"');
    expect(content.text).toContain('رمز استعادة كلمة السر: 4821');
    expect(content.text).toContain('Your password reset CODE: 4821');
    expect(content.text).toContain('10 minutes');
  });

  it('escapes the code in HTML', () => {
    const content = buildResetEmail({ code: '<b>1</b>', expiresInMinutes: 5 });
    expect(content.html).not.toContain('<b>1</b>');
    expect(content.html).toContain('&lt;b&gt;1&lt;/b&gt;');
  });
});

describe('injected fake sender', () => {
  it('captures the code of the reset e-mail', async () => {
    const sender = new FakeMailSender();
    await sendResetEmail(sender, 'user@example.com', { code: '9137', expiresInMinutes: 15 });
    expect(sender.sent).toHaveLength(1);
    expect(sender.sent[0].to).toBe('user@example.com');
    expect(sender.sent[0].text).toContain('9137');
    expect(sender.sent[0].html).toContain('9137');
  });
});

describe('console sender', () => {
  it('prints a framed block with recipient, code and expiry', async () => {
    const lines: string[] = [];
    const sender = new ConsoleMailSender(line => lines.push(line));
    await sendResetEmail(sender, 'user@example.com', { code: '1234', expiresInMinutes: 10 });
    const output = lines.join('\n');
    expect(lines[0]).toMatch(/^=+$/);
    expect(lines[lines.length - 1]).toMatch(/^=+$/);
    expect(output).toContain('MAIL TO: user@example.com');
    expect(output).toContain('CODE: 1234');
    expect(output).toContain('10 minutes');
  });
});

describe('createMailSender', () => {
  it('uses the console sender when MAIL_PROVIDER is unset or "console"', () => {
    const warn = jest.fn();
    expect(createMailSender({}, { warn })).toBeInstanceOf(ConsoleMailSender);
    expect(createMailSender(envOf(['MAIL_PROVIDER', 'console']), { warn })).toBeInstanceOf(ConsoleMailSender);
    expect(warn).not.toHaveBeenCalled();
  });

  it('falls back to console with a warning for an unknown provider', () => {
    const warn = jest.fn();
    expect(createMailSender(envOf(['MAIL_PROVIDER', 'carrier-pigeon']), { warn })).toBeInstanceOf(ConsoleMailSender);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0][0]).toContain('carrier-pigeon');
  });

  it('builds the SMTP sender from its env settings', () => {
    const sender = createMailSender(
      envOf(['MAIL_PROVIDER', 'smtp'], ['SMTP_HOST', 'localhost'], ['SMTP_PORT', '2525'], ['MAIL_FROM', 'shop@example.com'])
    );
    expect(sender).toBeInstanceOf(SmtpMailSender);
  });

  it('falls back to console with a warning when SMTP settings are incomplete', () => {
    const warn = jest.fn();
    expect(createMailSender(envOf(['MAIL_PROVIDER', 'smtp']), { warn })).toBeInstanceOf(ConsoleMailSender);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('builds the Resend sender and falls back when its key is missing', () => {
    const warn = jest.fn();
    const ready = createMailSender(
      envOf(['MAIL_PROVIDER', 'resend'], ['RESEND_API_KEY', crypto.randomUUID()], ['MAIL_FROM', 'shop@example.com']),
      { warn }
    );
    expect(ready).toBeInstanceOf(ResendMailSender);
    expect(createMailSender(envOf(['MAIL_PROVIDER', 'resend']), { warn })).toBeInstanceOf(ConsoleMailSender);
    expect(warn).toHaveBeenCalledTimes(1);
  });
});

describe('Resend sender', () => {
  it('posts the message to the Resend API', async () => {
    const resendKey = crypto.randomUUID();
    const fetchFn = jest.fn().mockResolvedValue({ ok: true, status: 200 });
    const sender = new ResendMailSender(resendKey, 'shop@example.com', fetchFn as unknown as typeof fetch);
    await sender.send(message);

    const [url, init] = fetchFn.mock.calls[0];
    expect(url).toBe('https://api.resend.com/emails');
    expect(init.method).toBe('POST');
    expect(init.headers.Authorization).toBe(`Bearer ${resendKey}`);
    expect(JSON.parse(init.body)).toEqual({
      from: 'shop@example.com',
      to: ['user@example.com'],
      subject: 'Subject',
      html: message.html,
      text: message.text
    });
  });

  it('rejects when the API answers with an error status', async () => {
    const fetchFn = jest.fn().mockResolvedValue({ ok: false, status: 422 });
    const sender = new ResendMailSender(crypto.randomUUID(), 'shop@example.com', fetchFn as unknown as typeof fetch);
    await expect(sender.send(message)).rejects.toThrow('422');
  });
});

interface FakeSmtp {
  port: number;
  commands: string[];
  readonly data: string;
  close(): Promise<void>;
}

function startFakeSmtp(): Promise<FakeSmtp> {
  const commands: string[] = [];
  let data = '';
  const server = net.createServer(socket => {
    let buffer = '';
    let inData = false;
    socket.on('error', () => undefined);
    socket.write('220 fake ready\r\n');

    const handle = (line: string): void => {
      commands.push(line);
      const verb = line.slice(0, 4).toUpperCase();
      if (verb === 'EHLO') socket.write('250-fake\r\n250 AUTH PLAIN\r\n');
      else if (verb === 'AUTH') socket.write('235 authenticated\r\n');
      else if (verb === 'DATA') {
        inData = true;
        socket.write('354 go ahead\r\n');
      } else if (verb === 'QUIT') socket.end('221 bye\r\n');
      else socket.write('250 ok\r\n');
    };

    const drain = (): void => {
      for (;;) {
        if (inData) {
          const end = buffer.indexOf('\r\n.\r\n');
          if (end < 0) return;
          data = buffer.slice(0, end);
          buffer = buffer.slice(end + 5);
          inData = false;
          socket.write('250 queued\r\n');
          continue;
        }
        const index = buffer.indexOf('\r\n');
        if (index < 0) return;
        const line = buffer.slice(0, index);
        buffer = buffer.slice(index + 2);
        handle(line);
      }
    };

    socket.on('data', chunk => {
      buffer += chunk.toString('utf8');
      drain();
    });
  });

  return new Promise(resolve => {
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address() as net.AddressInfo;
      resolve({
        port,
        commands,
        get data() {
          return data;
        },
        close: () => new Promise<void>(done => server.close(() => done()))
      });
    });
  });
}

function decodeBodies(raw: string): string {
  const pattern = /Content-Transfer-Encoding: base64\r\n\r\n([A-Za-z0-9+/=\r\n]+?)(?=\r\n--)/g;
  return Array.from(raw.matchAll(pattern))
    .map(match => Buffer.from(match[1].replace(/\r\n/g, ''), 'base64').toString('utf8'))
    .join('\n');
}

describe('SMTP sender', () => {
  let smtp: FakeSmtp;

  beforeEach(async () => {
    smtp = await startFakeSmtp();
  });

  afterEach(async () => {
    await smtp.close();
  });

  it('delivers the multipart message with authentication', async () => {
    const user = 'mailer';
    const pass = crypto.randomUUID();
    const sender = createMailSender(
      envOf(
        ['MAIL_PROVIDER', 'smtp'],
        ['SMTP_HOST', '127.0.0.1'],
        ['SMTP_PORT', String(smtp.port)],
        ['SMTP_USER', user],
        ['SMTP_PASS', pass],
        ['MAIL_FROM', 'Shop <shop@example.com>']
      )
    );
    await sendResetEmail(sender, 'user@example.com', { code: '7305', expiresInMinutes: 10 });

    const expectedAuth = Buffer.from(`\0${user}\0${pass}`, 'utf8').toString('base64');
    expect(smtp.commands).toContain(`AUTH PLAIN ${expectedAuth}`);
    expect(smtp.commands).toContain('MAIL FROM:<shop@example.com>');
    expect(smtp.commands).toContain('RCPT TO:<user@example.com>');
    expect(smtp.data).toContain('From: Shop <shop@example.com>');
    expect(smtp.data).toContain('multipart/alternative');
    expect(decodeBodies(smtp.data)).toContain('7305');
  });

  it('skips authentication when no SMTP_USER is configured', async () => {
    const sender = new SmtpMailSender({ host: '127.0.0.1', port: smtp.port, user: '', pass: '', from: 'shop@example.com' });
    await sender.send(message);
    expect(smtp.commands.some(command => command.startsWith('AUTH'))).toBe(false);
    expect(smtp.commands).toContain('RCPT TO:<user@example.com>');
  });

  it('rejects header injection in the recipient', async () => {
    const sender = new SmtpMailSender({ host: '127.0.0.1', port: smtp.port, user: '', pass: '', from: 'shop@example.com' });
    await expect(sender.send({ ...message, to: 'a@example.com\r\nBcc: b@example.com' })).rejects.toThrow('recipient');
  });
});
