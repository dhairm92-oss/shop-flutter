import { ConsoleMailSender, ConsoleWriter } from './console.sender';
import { buildResetEmail } from './mail.templates';
import { MailProviderName, MailSender, ResetEmailParams } from './mail.types';
import { ResendMailSender } from './resend.sender';
import { SmtpConfig, SmtpMailSender } from './smtp.sender';

export { ResendMailSender, SmtpMailSender };
export type { SmtpConfig };

const DEFAULT_SMTP_PORT = 587;

export interface MailFactoryOptions {
  warn?: (message: string) => void;
  write?: ConsoleWriter;
  fetchFn?: typeof fetch;
}

function readSmtpConfig(env: NodeJS.ProcessEnv): SmtpConfig | null {
  const host = (env.SMTP_HOST ?? '').trim();
  const from = (env.MAIL_FROM ?? '').trim();
  const port = Number(env.SMTP_PORT || DEFAULT_SMTP_PORT);
  if (!host || !from || !Number.isInteger(port) || port <= 0) return null;
  return { host, port, user: env.SMTP_USER ?? '', pass: env.SMTP_PASS ?? '', from };
}

function fallbackToConsole(options: MailFactoryOptions, warn: (message: string) => void, reason: string): MailSender {
  warn(`[mail] ${reason}; falling back to the console mail sender`);
  return new ConsoleMailSender(options.write);
}

/** Picks the mail sender from MAIL_PROVIDER; switching providers only needs an env change. */
export function createMailSender(env: NodeJS.ProcessEnv = process.env, options: MailFactoryOptions = {}): MailSender {
  const warn = options.warn ?? ((message: string) => console.warn(message));
  const provider = (env.MAIL_PROVIDER ?? '').trim().toLowerCase();

  if (provider === '' || provider === ('console' satisfies MailProviderName)) {
    return new ConsoleMailSender(options.write);
  }

  if (provider === ('smtp' satisfies MailProviderName)) {
    const config = readSmtpConfig(env);
    return config ? new SmtpMailSender(config) : fallbackToConsole(options, warn, 'SMTP_HOST or MAIL_FROM is missing or SMTP_PORT is invalid');
  }

  if (provider === ('resend' satisfies MailProviderName)) {
    const key = (env.RESEND_API_KEY ?? '').trim();
    const from = (env.MAIL_FROM ?? '').trim();
    return key && from
      ? new ResendMailSender(key, from, options.fetchFn)
      : fallbackToConsole(options, warn, 'RESEND_API_KEY or MAIL_FROM is missing');
  }

  return fallbackToConsole(options, warn, `Unknown MAIL_PROVIDER "${env.MAIL_PROVIDER}"`);
}

export async function sendResetEmail(sender: MailSender, to: string, params: ResetEmailParams): Promise<void> {
  const content = buildResetEmail(params);
  await sender.send({ to, subject: content.subject, html: content.html, text: content.text });
}
