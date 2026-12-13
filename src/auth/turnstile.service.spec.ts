import { describe, expect, it, vi, afterEach } from 'vitest';
import { BadRequestException } from '@nestjs/common';
import { TurnstileService } from './turnstile.service';

describe('TurnstileService', () => {
  const originalSecret = process.env.TURNSTILE_SECRET_KEY;

  afterEach(() => {
    if (originalSecret === undefined) {
      delete process.env.TURNSTILE_SECRET_KEY;
    } else {
      process.env.TURNSTILE_SECRET_KEY = originalSecret;
    }
    vi.restoreAllMocks();
  });

  it('skips verification when TURNSTILE_SECRET_KEY is not configured', async () => {
    delete process.env.TURNSTILE_SECRET_KEY;
    const service = new TurnstileService();
    await expect(service.verify(undefined)).resolves.toBeUndefined();
  });

  it('throws 400 when TURNSTILE_SECRET_KEY is set and token is missing', async () => {
    process.env.TURNSTILE_SECRET_KEY = 'secret-key';
    const service = new TurnstileService();
    await expect(service.verify('')).rejects.toThrow(BadRequestException);
  });

  it('verifies valid token against Cloudflare siteverify', async () => {
    process.env.TURNSTILE_SECRET_KEY = 'secret-key';
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ success: true }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const service = new TurnstileService();
    await expect(
      service.verify('valid-token', '1.2.3.4'),
    ).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenCalledWith(
      'https://challenges.cloudflare.com/turnstile/v0/siteverify',
      expect.objectContaining({ method: 'POST' }),
    );
  });

  it('throws 400 when Cloudflare siteverify returns success: false', async () => {
    process.env.TURNSTILE_SECRET_KEY = 'secret-key';
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ success: false }),
      }),
    );

    const service = new TurnstileService();
    await expect(service.verify('bad-token')).rejects.toThrow(
      BadRequestException,
    );
  });
});
