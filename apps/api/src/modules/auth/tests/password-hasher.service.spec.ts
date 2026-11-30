import { PasswordHasherService } from '../services/password-hasher.service';

describe('PasswordHasherService', () => {
  const hasher = new PasswordHasherService();

  it('hashes a password and verifies the matching plaintext', async () => {
    const hash = await hasher.hash('MobiGuard2026!');
    expect(hash.startsWith('scrypt$')).toBe(true);
    await expect(hasher.verify('MobiGuard2026!', hash)).resolves.toBe(true);
  });

  it('rejects a non-matching password', async () => {
    const hash = await hasher.hash('MobiGuard2026!');
    await expect(hasher.verify('WrongPass123!', hash)).resolves.toBe(false);
  });

  it('produces unique salted hashes for identical passwords', async () => {
    const hashA = await hasher.hash('MobiGuard2026!');
    const hashB = await hasher.hash('MobiGuard2026!');
    expect(hashA).not.toBe(hashB);
  });

  it('returns false for malformed stored hash formats', async () => {
    await expect(hasher.verify('MobiGuard2026!', 'plain-text')).resolves.toBe(
      false,
    );
  });
});
