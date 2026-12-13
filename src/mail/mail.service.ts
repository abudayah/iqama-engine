import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import nodemailer from 'nodemailer';

export const MAIL_TRANSPORT = Symbol('MAIL_TRANSPORT');

export interface MailTransport {
  sendMail(options: {
    from: string;
    to: string;
    subject: string;
    text: string;
    html: string;
  }): Promise<unknown>;
}

export interface ApprovalEmailInput {
  to: string;
  displayName?: string | null;
  masjidName: string;
}

export interface VerificationEmailInput {
  to: string;
  displayName?: string | null;
  code: string;
}

export interface SendMailResult {
  sent: boolean;
  skipped?: boolean;
  error?: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private smtpTransport: MailTransport | null = null;
  private warnedUnconfigured = false;

  constructor(
    @Optional()
    @Inject(MAIL_TRANSPORT)
    private readonly injectedTransport?: MailTransport,
  ) {}

  private resolveTransport(): MailTransport | null {
    if (this.injectedTransport) {
      return this.injectedTransport;
    }
    if (this.smtpTransport) {
      return this.smtpTransport;
    }

    const host = process.env.SMTP_HOST?.trim();
    if (!host) {
      return null;
    }

    const port = Number(process.env.SMTP_PORT || '587');
    const secure =
      process.env.SMTP_SECURE === 'true' ||
      (process.env.SMTP_SECURE !== 'false' && port === 465);
    const user = process.env.SMTP_USER?.trim();
    const pass = process.env.SMTP_PASS;

    this.smtpTransport = nodemailer.createTransport({
      host,
      port: Number.isFinite(port) && port > 0 ? port : 587,
      secure,
      ...(user ? { auth: { user, pass: pass ?? '' } } : {}),
    });

    return this.smtpTransport;
  }

  async sendApprovalEmail(input: ApprovalEmailInput): Promise<SendMailResult> {
    const transport = this.resolveTransport();
    if (!transport) {
      if (!this.warnedUnconfigured) {
        this.logger.warn(
          'SMTP_HOST is not configured; skipping approval email delivery.',
        );
        this.warnedUnconfigured = true;
      }
      return { sent: false, skipped: true };
    }

    const from = process.env.MAIL_FROM?.trim() || 'noreply@theisbc.ca';
    const baseUrl = (
      process.env.PUBLIC_APP_URL?.trim() || 'https://iqama.theisbc.ca'
    ).replace(/\/+$/, '');
    const adminUrl = `${baseUrl}/admin`;
    const subject = 'Your Iqama access request has been approved';

    const greeting = input.displayName?.trim()
      ? `Assalamu alaikum ${input.displayName.trim()},`
      : 'Assalamu alaikum,';

    const text = [
      greeting,
      '',
      `Your access request for ${input.masjidName} has been approved.`,
      'You can now sign in and complete your masjid setup:',
      adminUrl,
      '',
      'JazakAllahu khayran,',
      'Iqama Platform',
    ].join('\n');

    const safeGreeting = escapeHtml(greeting);
    const safeMasjidName = escapeHtml(input.masjidName);
    const safeAdminUrl = escapeHtml(adminUrl);

    const html = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; color: #111827; line-height: 1.6;">
        <p>${safeGreeting}</p>
        <p>Your access request for <strong>${safeMasjidName}</strong> has been approved.</p>
        <p>You can now sign in and complete your masjid setup.</p>
        <p style="margin: 24px 0;">
          <a href="${safeAdminUrl}" style="display: inline-block; background-color: #059669; color: #ffffff; text-decoration: none; padding: 12px 20px; border-radius: 6px; font-weight: 600;">
            Sign in to Admin Dashboard
          </a>
        </p>
        <p style="font-size: 13px; color: #6b7280;">
          Or copy and paste this link into your browser:<br />
          <a href="${safeAdminUrl}" style="color: #059669;">${safeAdminUrl}</a>
        </p>
        <p>JazakAllahu khayran,<br />Iqama Platform</p>
      </div>
    `.trim();

    try {
      await transport.sendMail({
        from,
        to: input.to,
        subject,
        text,
        html,
      });
      return { sent: true };
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unknown mail transport error';
      this.logger.error(
        `Failed to send approval email to ${input.to}: ${message}`,
      );
      return { sent: false, error: message };
    }
  }

  async sendVerificationEmail(
    input: VerificationEmailInput,
  ): Promise<SendMailResult> {
    const transport = this.resolveTransport();
    if (!transport) {
      if (!this.warnedUnconfigured) {
        this.logger.warn(
          'SMTP_HOST is not configured; skipping verification email delivery.',
        );
        this.warnedUnconfigured = true;
      }
      return { sent: false, skipped: true };
    }

    const from = process.env.MAIL_FROM?.trim() || 'noreply@theisbc.ca';
    const baseUrl = (
      process.env.PUBLIC_APP_URL?.trim() || 'https://iqama.theisbc.ca'
    ).replace(/\/+$/, '');
    const verifyUrl = `${baseUrl}/signup?verify=${encodeURIComponent(input.code)}&email=${encodeURIComponent(input.to)}`;
    const subject = 'Verify your email address — Iqama';

    const greeting = input.displayName?.trim()
      ? `Assalamu alaikum ${input.displayName.trim()},`
      : 'Assalamu alaikum,';

    const text = [
      greeting,
      '',
      `Your Iqama verification code is: ${input.code}`,
      'This code expires in 20 minutes.',
      '',
      'Or click the link below to verify your email:',
      verifyUrl,
      '',
      'JazakAllahu khayran,',
      'Iqama Platform',
    ].join('\n');

    const safeGreeting = escapeHtml(greeting);
    const safeCode = escapeHtml(input.code);
    const safeVerifyUrl = escapeHtml(verifyUrl);

    const html = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; color: #111827; line-height: 1.6;">
        <p>${safeGreeting}</p>
        <p>Your Iqama verification code is:</p>
        <p style="font-size: 28px; font-weight: 700; letter-spacing: 6px; margin: 16px 0; color: #059669;">
          ${safeCode}
        </p>
        <p style="font-size: 13px; color: #6b7280;">This code expires in 20 minutes.</p>
        <p style="margin: 24px 0;">
          <a href="${safeVerifyUrl}" style="display: inline-block; background-color: #059669; color: #ffffff; text-decoration: none; padding: 12px 20px; border-radius: 6px; font-weight: 600;">
            Verify Email Address
          </a>
        </p>
        <p style="font-size: 13px; color: #6b7280;">
          Or copy and paste this link into your browser:<br />
          <a href="${safeVerifyUrl}" style="color: #059669;">${safeVerifyUrl}</a>
        </p>
        <p>JazakAllahu khayran,<br />Iqama Platform</p>
      </div>
    `.trim();

    try {
      await transport.sendMail({
        from,
        to: input.to,
        subject,
        text,
        html,
      });
      return { sent: true };
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unknown mail transport error';
      this.logger.error(
        `Failed to send verification email to ${input.to}: ${message}`,
      );
      return { sent: false, error: message };
    }
  }
}
