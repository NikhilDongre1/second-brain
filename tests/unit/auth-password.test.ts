import { describe, expect, it } from 'vitest';

import { hashPassword, verifyPassword } from '@/auth/password';

const PASSWORD = 'correct horse battery staple';

describe('password hashing', () => {
  it('verifies a matching password', async () => {
    const hash = await hashPassword(PASSWORD);

    expect(hash).toMatch(/^scrypt:[A-Za-z0-9_-]+:[A-Za-z0-9_-]+$/);
    expect(hash).not.toContain('$');
    expect(hash).not.toContain(PASSWORD);
    await expect(verifyPassword(PASSWORD, hash)).resolves.toBe(true);
  });

  it('rejects a wrong password', async () => {
    const hash = await hashPassword(PASSWORD);

    await expect(verifyPassword('wrong password', hash)).resolves.toBe(false);
  });

  it('uses a fresh salt for every hash', async () => {
    const first = await hashPassword(PASSWORD);
    const second = await hashPassword(PASSWORD);

    expect(first).not.toBe(second);
    await expect(verifyPassword(PASSWORD, first)).resolves.toBe(true);
    await expect(verifyPassword(PASSWORD, second)).resolves.toBe(true);
  });

  it('rejects malformed hashes', async () => {
    const malformed = [
      '',
      'scrypt:salt',
      'bcrypt:c2FsdA:aGFzaA',
      'scrypt::aGFzaA',
      'scrypt:c2FsdA:',
      'scrypt$c2FsdA$aGFzaA',
    ];

    for (const hash of malformed) {
      await expect(verifyPassword(PASSWORD, hash)).resolves.toBe(false);
    }
  });

  it('rejects empty passwords when hashing', async () => {
    await expect(hashPassword('')).rejects.toThrow(/empty/);
  });
});
