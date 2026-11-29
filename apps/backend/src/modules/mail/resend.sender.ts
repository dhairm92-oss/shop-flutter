import { MailMessage, MailSender } from './mail.types';

const RESEND_ENDPOINT = 'https://api.resend.com/emails';
const RESEND_TIMEOUT_MS = 15000;

export class ResendMailSender implements MailSender {
  constructor(
    private readonly key: string,
    private readonly from: string,
    private readonly fetchFn: typeof fetch = fetch
  ) {}

  public async send(message: MailMessage): Promise<void> {
    const response = await this.fetchFn(RESEND_ENDPOINT, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.key}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        from: this.from,
        to: [message.to],
        subject: message.subject,
        html: message.html,
        text: message.text
      }),
      signal: AbortSignal.timeout(RESEND_TIMEOUT_MS)
    });
    if (!response.ok) {
      throw new Error(`Resend API request failed with status ${response.status}`);
    }
  }
}
