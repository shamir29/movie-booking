import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import { Resend } from 'resend';
import { withRetryAndTimeout } from '../common/utils/resilient-call';

export interface SendEmailOptions {
  to: string;
  subject: string;
  html: string;
  attachments?: {
    filename: string;
    content: Buffer;
    contentType?: string;
  }[];
}

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private resend: Resend | null = null;
  private transporter: nodemailer.Transporter | null = null;
  private readonly fromAddress: string;

  constructor(private readonly configService: ConfigService) {
    this.fromAddress =
      this.configService.get<string>('EMAIL_FROM') ||
      'CineVerse <tickets@cineverse.local>';

    const resendKey = this.configService.get<string>('RESEND_API_KEY');
    if (resendKey) {
      this.resend = new Resend(resendKey);
    }

    const smtpHost = this.configService.get<string>('SMTP_HOST');
    if (smtpHost) {
      this.transporter = nodemailer.createTransport({
        host: smtpHost,
        port: Number(this.configService.get<string>('SMTP_PORT') || 587),
        auth: {
          user: this.configService.get<string>('SMTP_USER'),
          pass: this.configService.get<string>('SMTP_PASS'),
        },
      });
    }
  }

  async sendEmail(options: SendEmailOptions): Promise<void> {
    if (this.resend) {
      try {
        await withRetryAndTimeout(
          () =>
            this.resend!.emails.send({
              from: this.fromAddress,
              to: options.to,
              subject: options.subject,
              html: options.html,
              attachments: options.attachments?.map((att) => ({
                filename: att.filename,
                content: att.content,
              })),
            }),
          { timeoutMs: 8000, retries: 2, label: 'Resend sendEmail', logger: this.logger },
        );
        this.logger.log(`Email sent via Resend to ${options.to}: ${options.subject}`);
      } catch (err) {
        this.logger.error(
          `Non-blocking Resend delivery failure for ${options.to}: ${(err as Error).message}`,
        );
      }
      return;
    }

    if (this.transporter) {
      try {
        await withRetryAndTimeout(
          () =>
            this.transporter!.sendMail({
              from: this.fromAddress,
              to: options.to,
              subject: options.subject,
              html: options.html,
              attachments: options.attachments?.map((att) => ({
                filename: att.filename,
                content: att.content,
                contentType: att.contentType,
              })),
            }),
          { timeoutMs: 8000, retries: 2, label: 'SMTP sendMail', logger: this.logger },
        );
        this.logger.log(`Email sent via SMTP to ${options.to}: ${options.subject}`);
      } catch (err) {
        this.logger.error(
          `Non-blocking SMTP delivery failure for ${options.to}: ${(err as Error).message}`,
        );
      }
      return;
    }

    this.logger.log(
      `[DEV EMAIL FALLBACK] To: ${options.to} | Subject: ${options.subject} | Attachments: ${options.attachments?.length ?? 0}`,
    );
  }
}
