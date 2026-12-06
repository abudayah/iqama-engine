import { randomBytes, createHash, scryptSync, timingSafeEqual } from 'crypto';

export const sha256 = (value: string): string =>
  createHash('sha256').update(value).digest('hex');

export function hashPassword(password: string): string {
  const salt = randomBytes(16);
  const derived = scryptSync(password, salt, 64);
  return `scrypt$${salt.toString('hex')}$${derived.toString('hex')}`;
}

export function verifyPassword(password: string, encoded: string): boolean {
  const [algorithm, saltHex, hashHex] = encoded.split('$');
  if (algorithm !== 'scrypt' || !saltHex || !hashHex) return false;
  try {
    const expected = Buffer.from(hashHex, 'hex');
    const actual = scryptSync(
      password,
      Buffer.from(saltHex, 'hex'),
      expected.length,
    );
    return (
      expected.length === actual.length && timingSafeEqual(expected, actual)
    );
  } catch {
    return false;
  }
}

export const DUMMY_PASSWORD_HASH = hashPassword('invalid-login-padding');

export function parseCookie(
  cookieHeader: string | undefined,
  name: string,
): string | undefined {
  const pair = (cookieHeader ?? '')
    .split(';')
    .map((v) => v.trim())
    .find((v) => v.startsWith(`${name}=`));
  if (!pair) return undefined;
  try {
    return decodeURIComponent(pair.slice(name.length + 1));
  } catch {
    return undefined;
  }
}

export function generateApiKey(): {
  plaintext: string;
  prefix: string;
  hash: string;
} {
  const secret = randomBytes(32).toString('base64url');
  const prefix = randomBytes(6).toString('hex');
  const plaintext = `iqm_${prefix}_${secret}`;
  return { plaintext, prefix, hash: sha256(plaintext) };
}
