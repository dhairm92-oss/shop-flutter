import crypto from 'crypto';
import net from 'net';
import tls from 'tls';
import { MailMessage, MailSender } from './mail.types';

const SMTP_TIMEOUT_MS = 15000;
const SMTP_IMPLICIT_TLS_PORT = 465;

export interface SmtpConfig {
  host: string;
  port: number;
  user: string;
  pass: string;
  from: string;
}

interface Reply {
  code: number;
  text: string;
}

interface ReplyReader {
  next(): Promise<Reply>;
  dispose(): void;
}

interface Connection {
  socket: net.Socket;
  reader: ReplyReader;
}

function assertHeaderSafe(value: string, label: string): void {
  if (/[\r\n]/.test(value)) {
    throw new Error(`Invalid ${label}: line breaks are not allowed`);
  }
}

function extractAddress(value: string): string {
  const match = /<([^>]+)>/.exec(value);
  return (match ? match[1] : value).trim();
}

function encodeHeader(value: string): string {
  return `=?UTF-8?B?${Buffer.from(value, 'utf8').toString('base64')}?=`;
}

function wrapBase64(value: string): string {
  return Buffer.from(value, 'utf8').toString('base64').match(/.{1,76}/g)?.join('\r\n') ?? '';
}

function buildMime(from: string, message: MailMessage): string {
  const boundary = `mail_${crypto.randomUUID()}`;
  const part = (type: string, body: string): string[] => [
    `--${boundary}`,
    `Content-Type: ${type}; charset=utf-8`,
    'Content-Transfer-Encoding: base64',
    '',
    wrapBase64(body)
  ];
  return [
    `From: ${from}`,
    `To: ${message.to}`,
    `Subject: ${encodeHeader(message.subject)}`,
    `Date: ${new Date().toUTCString()}`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    '',
    ...part('text/plain', message.text),
    ...part('text/html', message.html),
    `--${boundary}--`
  ].join('\r\n');
}

function createReplyReader(socket: net.Socket): ReplyReader {
  let buffer = '';
  let current: string[] = [];
  let failure: Error | null = null;
  let waiter: { resolve: (reply: Reply) => void; reject: (error: Error) => void } | null = null;
  const replies: Reply[] = [];

  const deliver = (): void => {
    if (!waiter) return;
    if (replies.length > 0) {
      const pending = waiter;
      waiter = null;
      pending.resolve(replies.shift() as Reply);
    } else if (failure) {
      const pending = waiter;
      waiter = null;
      pending.reject(failure);
    }
  };

  const onData = (chunk: Buffer): void => {
    buffer += chunk.toString('utf8');
    let index = buffer.indexOf('\r\n');
    while (index >= 0) {
      const line = buffer.slice(0, index);
      buffer = buffer.slice(index + 2);
      current.push(line);
      if (/^\d{3}( |$)/.test(line)) {
        replies.push({ code: Number(line.slice(0, 3)), text: current.join('\n') });
        current = [];
      }
      index = buffer.indexOf('\r\n');
    }
    deliver();
  };

  const onFailure = (error: Error): void => {
    failure = error;
    deliver();
  };

  socket.on('data', onData);
  socket.on('error', onFailure);
  socket.on('close', () => onFailure(new Error('SMTP connection closed')));

  return {
    next: () =>
      new Promise<Reply>((resolve, reject) => {
        waiter = { resolve, reject };
        deliver();
      }),
    dispose: () => {
      socket.off('data', onData);
    }
  };
}

function openConnection(config: SmtpConfig): Promise<Connection> {
  return new Promise<Connection>((resolve, reject) => {
    const implicitTls = config.port === SMTP_IMPLICIT_TLS_PORT;
    const socket: net.Socket = implicitTls
      ? tls.connect({ host: config.host, port: config.port, servername: net.isIP(config.host) ? undefined : config.host })
      : net.connect({ host: config.host, port: config.port });
    socket.setTimeout(SMTP_TIMEOUT_MS, () => socket.destroy(new Error('SMTP connection timed out')));
    socket.once('error', reject);
    socket.once(implicitTls ? 'secureConnect' : 'connect', () => resolve({ socket, reader: createReplyReader(socket) }));
  });
}

function upgradeToTls(connection: Connection, host: string): Promise<Connection> {
  connection.reader.dispose();
  return new Promise<Connection>((resolve, reject) => {
    const secure = tls.connect({ socket: connection.socket, servername: net.isIP(host) ? undefined : host });
    secure.once('error', reject);
    secure.once('secureConnect', () => resolve({ socket: secure, reader: createReplyReader(secure) }));
  });
}

async function expectReply(connection: Connection, expected: number[]): Promise<Reply> {
  const reply = await connection.reader.next();
  if (!expected.includes(reply.code)) {
    throw new Error(`SMTP server replied unexpectedly: ${reply.text}`);
  }
  return reply;
}

async function command(connection: Connection, line: string, expected: number[]): Promise<Reply> {
  connection.socket.write(`${line}\r\n`);
  return expectReply(connection, expected);
}

export class SmtpMailSender implements MailSender {
  constructor(private readonly config: SmtpConfig) {}

  public async send(message: MailMessage): Promise<void> {
    assertHeaderSafe(message.to, 'recipient');
    assertHeaderSafe(message.subject, 'subject');
    assertHeaderSafe(this.config.from, 'sender');
    let connection = await openConnection(this.config);
    try {
      connection = await this.handshake(connection);
      await this.authenticate(connection);
      await command(connection, `MAIL FROM:<${extractAddress(this.config.from)}>`, [250]);
      await command(connection, `RCPT TO:<${extractAddress(message.to)}>`, [250, 251]);
      await command(connection, 'DATA', [354]);
      connection.socket.write(`${buildMime(this.config.from, message)}\r\n.\r\n`);
      await expectReply(connection, [250]);
      connection.socket.write('QUIT\r\n');
    } finally {
      connection.socket.destroy();
    }
  }

  private async handshake(initial: Connection): Promise<Connection> {
    await expectReply(initial, [220]);
    const hello = await command(initial, 'EHLO localhost', [250]);
    const canUpgrade = this.config.port !== SMTP_IMPLICIT_TLS_PORT && /STARTTLS/i.test(hello.text);
    if (!canUpgrade) return initial;
    await command(initial, 'STARTTLS', [220]);
    const secure = await upgradeToTls(initial, this.config.host);
    await command(secure, 'EHLO localhost', [250]);
    return secure;
  }

  private async authenticate(connection: Connection): Promise<void> {
    if (!this.config.user) return;
    const credentials = Buffer.from(`\0${this.config.user}\0${this.config.pass}`, 'utf8').toString('base64');
    await command(connection, `AUTH PLAIN ${credentials}`, [235]);
  }
}
