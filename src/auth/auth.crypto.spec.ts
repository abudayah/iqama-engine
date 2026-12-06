import { describe, expect, it } from 'vitest';
import {
  generateApiKey,
  hashPassword,
  hashPasswordAsync,
  safeEqualHex,
  sha256,
  verifyPassword,
  verifyPasswordAsync,
} from './auth.crypto';
describe('admin credential crypto', () => {
  it('hashes passwords with scrypt and verifies only the matching password', () => {
    const hash = hashPassword('a-long-test-password');
    expect(hash.startsWith('scrypt$')).toBe(true);
    expect(verifyPassword('a-long-test-password', hash)).toBe(true);
    expect(verifyPassword('wrong-password', hash)).toBe(false);
  });
  it('hashes and verifies passwords asynchronously and compares hex digests safely', async () => {
    const hash = await hashPasswordAsync('async-test-password-123');
    expect(hash.startsWith('scrypt$')).toBe(true);
    await expect(
      verifyPasswordAsync('async-test-password-123', hash),
    ).resolves.toBe(true);
    await expect(verifyPasswordAsync('wrong-password', hash)).resolves.toBe(
      false,
    );
    await expect(verifyPasswordAsync('x', 'invalid-format')).resolves.toBe(
      false,
    );
    const digest = sha256('csrf-token');
    expect(safeEqualHex(digest, sha256('csrf-token'))).toBe(true);
    expect(safeEqualHex(digest, sha256('other-token'))).toBe(false);
    expect(safeEqualHex(digest, 'short')).toBe(false);
  });
  it('generates unique opaque API credentials and stores only their digest', () => {
    const a = generateApiKey(),
      b = generateApiKey();
    expect(a.plaintext).not.toBe(b.plaintext);
    expect(a.hash).toBe(sha256(a.plaintext));
    expect(a.plaintext).not.toContain(a.hash);
  });
});
