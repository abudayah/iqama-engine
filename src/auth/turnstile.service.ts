import { BadRequestException, Injectable, Logger } from '@nestjs/common';

const TURNSTILE_VERIFY_URL =
  'https://challenges.cloudflare.com/turnstile/v0/siteverify';
const TURNSTILE_TIMEOUT_MS = 5_000;

@Injectable()
export class TurnstileService {
  private readonly logger = new Logger(TurnstileService.name);

  async verify(token: string | undefined, remoteIp?: string): Promise<void> {
    const secret = process.env.TURNSTILE_SECRET_KEY?.trim();
    if (!secret) {
      return;
    }

    const responseToken = token?.trim();
    if (!responseToken) {
      throw new BadRequestException('Bot verification token is required');
    }

    const params = new URLSearchParams({
      secret,
      response: responseToken,
    });
    if (remoteIp) {
      params.set('remoteip', remoteIp);
    }

    let res: Response;
    try {
      res = await fetch(TURNSTILE_VERIFY_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: params.toString(),
        signal: AbortSignal.timeout(TURNSTILE_TIMEOUT_MS),
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Network error';
      this.logger.warn(`Turnstile verification request failed: ${message}`);
      throw new BadRequestException(
        'Bot verification failed. Please try again.',
      );
    }

    if (!res.ok) {
      throw new BadRequestException(
        'Bot verification failed. Please try again.',
      );
    }

    const body = (await res.json()) as { success?: boolean };
    if (!body?.success) {
      throw new BadRequestException(
        'Bot verification failed. Please try again.',
      );
    }
  }
}
