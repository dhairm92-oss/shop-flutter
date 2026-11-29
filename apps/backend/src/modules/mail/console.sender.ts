import { MailMessage, MailSender } from './mail.types';

export type ConsoleWriter = (line: string) => void;

const FRAME_WIDTH = 60;

function frame(message: MailMessage): string[] {
  const border = '='.repeat(FRAME_WIDTH);
  return [
    border,
    `MAIL TO: ${message.to}`,
    `SUBJECT: ${message.subject}`,
    '-'.repeat(FRAME_WIDTH),
    ...message.text.split('\n'),
    border
  ];
}

export class ConsoleMailSender implements MailSender {
  constructor(private readonly write: ConsoleWriter = line => console.log(line)) {}

  public async send(message: MailMessage): Promise<void> {
    for (const line of frame(message)) {
      this.write(line);
    }
  }
}
