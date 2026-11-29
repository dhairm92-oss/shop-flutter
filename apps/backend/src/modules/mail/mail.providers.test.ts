import net from 'net';
import { AddressInfo } from 'net';
import { ConsoleMailSender } from './console.sender';
import { createMailSender } from './mail.factory';
import { MailMessage } from './mail.types';
import { ResendMailSender } from './resend.sender';
import { SmtpMailSender } from './smtp.sender';

const message: MailMessage = {
  to: 'user@example.com',
  subject: 'Reset code',
  html: '<p>CODE 4821</p>',
  text: 'CODE 4821'
};

interface FakeSmtp {
  port: number;
  commands: string[];
  data: string[];
  close(): Promise<void>;
}

function startFakeSmtp(): Promise<FakeSmtp> {
  const commands: string[] = [];
  const data: string[] = [];
  const sockets = new Set<net.Socket>();

  const server = net.createServer(socket => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
    socket.on('error', () => undefined);
    let buffer = '';
    let inData = false;
    socket.write('220 fake ready\r\n');

    const handleLine = (line: string): void => {
      commands.push(line);
      if (line.startsWith('AUTH PLAIN')) socket.write('235 ok\r\n');
      else if (line.startsWith('DATA')) {
        inData = true;
        socket.write('354 go\r\n');
      } else if (line.startsWith('QUIT')) socket.write('221 bye\r\n');
      else socket.write('250 ok\r\n');
    };

    socket.on('data', chunk => {
      buffer += chunk.toString('utf8');
      for (;;) {
        if (inData) {
          const end = buffer.indexOf('\r\n.\r\n');
          if (end < 0) return;
          data.push(buffer.slice(0, end));
          buffer = buffer.slice(end + 5);
          inData = false;
          socket.write('250 queued\r\n');
        } else {
          const index = buffer.indexOf('\r\n');
          if (index < 0) return;
          const line = buffer.slice(0, index);
          buffer = buffer.slice(index + 2);
          handleLine(line);
        }
      }
    });
  });

  return new Promise<FakeSmtp>(resolve => {
    server.listen(0, '127.0.0.1', () => {
      resolve({
        port: (server.address() as AddressInfo).port,
        commands,
        data,
        close: () =>
          new Promise<void>(done => {
            sockets.forEach(socket => socket.destroy());
            server.close(() => done());
          })
      });
    });
  });
}

function decodeParts(raw: string): string[] {
  return raw
    .split(/^--mail_.*$/m)
    .map(part => part.split('\r\n\r\n').slice(1).join('').replace(/\s+/g, ''))
    .filter(body => body.length > 0 && /^[A-Za-z0-9+/=]+$/.test(body))
    .map(body => Buffer.from(body, 'base64').toString('utf8'));
}

describe('SmtpMailSender', () => {
  let smtp: FakeSmtp;

  beforeEach(async () => {
    smtp = await startFakeSmtp();
  });

  afterEach(async () => {
    await smtp.close();
  });

  it('delivers the message with the code through the SMTP dialogue', async () => {
    const sender = new SmtpMailSender({ host: '127.0.0.1', port: smtp.port, user: '', pass: '', from: 'Store <store@example.com>' });
    await sender.send(message);
    expect(smtp.commands).toContain('MAIL FROM:<store@example.com>');
    expect(smtp.commands).toContain('RCPT TO:<user@example.com>');
    expect(smtp.data).toHaveLength(1);
    expect(smtp.data[0]).toContain('To: user@example.com');
    const bodies = decodeParts(smtp.data[0]);
    expect(bodies).toContain('CODE 4821');
    expect(bodies).toContain('<p>CODE 4821</p>');
  });

  it('authenticates when credentials are configured', async () => {
    const sender = new SmtpMailSender({ host: '127.0.0.1', port: smtp.port, user: 'mailer', pass: 'secret', from: 'store@example.com' });
    await sender.send(message);
    const expected = Buffer.from('\0mailer\0secret', 'utf8').toString('base64');
    expect(smtp.commands).toContain(`AUTH PLAIN ${expected}`);
  });

  it('rejects line breaks in the recipient before connecting', async () => {
    const sender = new SmtpMailSender({ host: '127.0.0.1', port: smtp.port, user: '', pass: '', from: 'store@example.com' });
    await expect(sender.send({ ...message, to: 'a@example.com\r\nBcc: b@example.com' })).rejects.toThrow('line breaks');
    expect(smtp.commands).toHaveLength(0);
  });
});

describe('ResendMailSender', () => {
  it('posts the message to the Resend API with the bearer key', async () => {
    const fetchFn = jest.fn().mockResolvedValue({ ok: true, status: 200 });
    const sender = new ResendMailSender('re_key', 'store@example.com', fetchFn as unknown as typeof fetch);
    await sender.send(message);
    expect(fetchFn).toHaveBeenCalledTimes(1);
    const [url, init] = fetchFn.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.resend.com/emails');
    expect(init.method).toBe('POST');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer re_key');
    const body = JSON.parse(init.body as string) as Record<string, unknown>;
    expect(body.to).toEqual(['user@example.com']);
    expect(body.from).toBe('store@example.com');
    expect(body.text).toBe('CODE 4821');
    expect(body.html).toBe('<p>CODE 4821</p>');
  });

  it('throws when the API answers with an error status', async () => {
    const fetchFn = jest.fn().mockResolvedValue({ ok: false, status: 422 });
    const sender = new ResendMailSender('re_key', 'store@example.com', fetchFn as unknown as typeof fetch);
    await expect(sender.send(message)).rejects.toThrow('422');
  });
});

describe('createMailSender providers', () => {
  it('builds the SMTP and Resend senders from env values', () => {
    const warn = jest.fn();
    const smtp = createMailSender({ MAIL_PROVIDER: 'smtp', SMTP_HOST: 'smtp.example.com', SMTP_PORT: '587', MAIL_FROM: 'store@example.com' }, { warn });
    const resend = createMailSender({ MAIL_PROVIDER: 'resend', RESEND_API_KEY: 'k', MAIL_FROM: 'store@example.com' }, { warn });
    expect(smtp).toBeInstanceOf(SmtpMailSender);
    expect(resend).toBeInstanceOf(ResendMailSender);
    expect(warn).not.toHaveBeenCalled();
  });

  it('falls back to console with a warning when provider settings are missing', () => {
    const warn = jest.fn();
    expect(createMailSender({ MAIL_PROVIDER: 'smtp' }, { warn })).toBeInstanceOf(ConsoleMailSender);
    expect(createMailSender({ MAIL_PROVIDER: 'resend' }, { warn })).toBeInstanceOf(ConsoleMailSender);
    expect(createMailSender({ MAIL_PROVIDER: 'carrier-pigeon' }, { warn })).toBeInstanceOf(ConsoleMailSender);
    expect(warn).toHaveBeenCalledTimes(3);
  });
});
