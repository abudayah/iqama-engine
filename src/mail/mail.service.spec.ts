import { describe, expect, it, vi } from 'vitest';
import { MailService } from './mail.service';

describe('MailService', () => {
  it('sends approval email from noreply@theisbc.ca with /admin CTA link', async () => {
    const sendMail = vi.fn().mockResolvedValue({ messageId: 'msg-1' });
    const service = new MailService({ sendMail });

    const result = await service.sendApprovalEmail({
      to: 'imam@masjid.ca',
      displayName: 'Bilal Ahmad',
      masjidName: 'Masjid al-Sahaba',
    });

    expect(result).toEqual({ sent: true });
    expect(sendMail).toHaveBeenCalledTimes(1);
    const call = sendMail.mock.calls[0][0];
    expect(call.from).toBe('noreply@theisbc.ca');
    expect(call.to).toBe('imam@masjid.ca');
    expect(call.subject).toBe('Your Iqama access request has been approved');
    expect(call.text).toContain('Masjid al-Sahaba');
    expect(call.text).toContain('https://iqama.theisbc.ca/admin');
    expect(call.html).toContain('Masjid al-Sahaba');
    expect(call.html).toContain('https://iqama.theisbc.ca/admin');
  });

  it('skips gracefully without throwing when SMTP_HOST is not configured', async () => {
    const prevHost = process.env.SMTP_HOST;
    delete process.env.SMTP_HOST;
    try {
      const service = new MailService();
      const result = await service.sendApprovalEmail({
        to: 'imam@masjid.ca',
        masjidName: 'Masjid al-Sahaba',
      });
      expect(result).toEqual({ sent: false, skipped: true });
    } finally {
      if (prevHost !== undefined) {
        process.env.SMTP_HOST = prevHost;
      }
    }
  });

  it('catches transport errors without throwing', async () => {
    const sendMail = vi.fn().mockRejectedValue(new Error('SMTP down'));
    const service = new MailService({ sendMail });

    const result = await service.sendApprovalEmail({
      to: 'imam@masjid.ca',
      masjidName: 'Masjid al-Sahaba',
    });

    expect(result).toEqual({ sent: false, error: 'SMTP down' });
  });

  it('sends verification email with 6-digit code and /signup?verify= link', async () => {
    const sendMail = vi.fn().mockResolvedValue({ messageId: 'msg-2' });
    const service = new MailService({ sendMail });

    const result = await service.sendVerificationEmail({
      to: 'imam@masjid.ca',
      displayName: 'Bilal Ahmad',
      code: '123456',
    });

    expect(result).toEqual({ sent: true });
    const call = sendMail.mock.calls[0][0];
    expect(call.from).toBe('noreply@theisbc.ca');
    expect(call.to).toBe('imam@masjid.ca');
    expect(call.text).toContain('123456');
    expect(call.text).toContain(
      'https://iqama.theisbc.ca/signup?verify=123456&email=imam%40masjid.ca',
    );
  });
});
