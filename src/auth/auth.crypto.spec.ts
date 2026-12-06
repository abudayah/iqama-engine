import { describe, expect, it } from 'vitest';
import { generateApiKey, hashPassword, sha256, verifyPassword } from './auth.crypto';
describe('admin credential crypto', () => {
  it('hashes passwords with scrypt and verifies only the matching password', () => {
    const hash = hashPassword('a-long-test-password');
    expect(hash.startsWith('scrypt$')).toBe(true);
    expect(verifyPassword('a-long-test-password', hash)).toBe(true);
    expect(verifyPassword('wrong-password', hash)).toBe(false);
  });
  it('generates unique opaque API credentials and stores only their digest', () => {
    const a = generateApiKey(), b = generateApiKey();
    expect(a.plaintext).not.toBe(b.plaintext);
    expect(a.hash).toBe(sha256(a.plaintext));
    expect(a.plaintext).not.toContain(a.hash);
  });
});
