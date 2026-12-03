import nodemailer from 'nodemailer';
import type { TestNotificationBody } from '@pricepulse/contracts';
import { ExternalServiceError, ValidationError } from '@pricepulse/shared';
import type { ApiConfig } from '../config/env.js';

export interface TestNotificationResult {
  channel: TestNotificationBody['channel'];
  providerMessageId: string | null;
  sentAt: string;
}

export class NotificationTestService {
  public constructor(private readonly config: ApiConfig) {}

  public async sendTest(input: TestNotificationBody): Promise<TestNotificationResult> {
    const text = `PricePulse verification message sent at ${new Date().toISOString()}. Notification channel is configured.`;

    if (input.channel === 'telegram') {
      const botToken = this.config.TELEGRAM_BOT_TOKEN?.trim();
      if (!botToken) {
        throw new ValidationError('TELEGRAM_BOT_TOKEN is not configured on the server');
      }

      const response = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
        method: 'POST',
        signal: AbortSignal.timeout(10_000),
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          chat_id: input.destination,
          text,
          disable_web_page_preview: true,
        }),
      });

      if (!response.ok) {
        throw new ExternalServiceError(`Telegram Bot API returned HTTP ${String(response.status)}`);
      }

      const payload = (await response.json()) as { result?: { message_id?: number } };
      return {
        channel: 'telegram',
        providerMessageId:
          payload.result?.message_id !== undefined ? String(payload.result.message_id) : null,
        sentAt: new Date().toISOString(),
      };
    }

    const smtpHost = this.config.SMTP_HOST?.trim();
    if (!smtpHost) {
      throw new ValidationError('SMTP_HOST is not configured on the server');
    }

    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port: this.config.SMTP_PORT,
      secure: this.config.SMTP_SECURE,
      ...(this.config.SMTP_USER && this.config.SMTP_PASS
        ? { auth: { user: this.config.SMTP_USER, pass: this.config.SMTP_PASS } }
        : {}),
    });

    try {
      const info = await transporter.sendMail({
        from: this.config.SMTP_FROM,
        to: input.destination,
        subject: 'PricePulse Notification Verification',
        text,
      });
      return {
        channel: 'email',
        providerMessageId: info.messageId ?? null,
        sentAt: new Date().toISOString(),
      };
    } catch (error) {
      throw new ExternalServiceError('SMTP delivery failed', undefined, error);
    } finally {
      transporter.close();
    }
  }
}
