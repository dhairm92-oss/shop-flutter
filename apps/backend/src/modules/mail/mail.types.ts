export interface MailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export interface MailSender {
  send(message: MailMessage): Promise<void>;
}

export type MailProviderName = 'console' | 'smtp' | 'resend';

export interface ResetEmailParams {
  code: string;
  expiresInMinutes: number;
}

export interface ResetEmailContent {
  subject: string;
  html: string;
  text: string;
}
