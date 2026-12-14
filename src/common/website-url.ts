import { BadRequestException } from '@nestjs/common';

const SCHEME_RE = /^[a-zA-Z][a-zA-Z0-9+.-]*:/;

/**
 * Normalizes and validates an optional masjid website URL.
 * Returns `undefined` if `raw` is `undefined`, or `null` if `raw` is `null`/empty.
 */
export function normalizeOptionalWebsiteUrl(
  raw: string | null | undefined,
): string | null | undefined {
  if (raw === undefined) return undefined;
  if (raw === null) return null;

  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (trimmed.length > 500) {
    throw new BadRequestException('websiteUrl must be at most 500 characters');
  }

  const candidate = SCHEME_RE.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const url = new URL(candidate);
    if (
      (url.protocol !== 'http:' && url.protocol !== 'https:') ||
      !url.hostname.includes('.')
    ) {
      throw new BadRequestException('websiteUrl must be a valid http(s) URL');
    }
    return url.toString();
  } catch (err) {
    if (err instanceof BadRequestException) throw err;
    throw new BadRequestException('websiteUrl must be a valid http(s) URL');
  }
}
