import { randomBytes, scrypt } from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(scrypt);

const password = process.env.OWNER_PASSWORD;

if (!password) {
  console.error('Set OWNER_PASSWORD before running this script.');
  process.exitCode = 1;
} else {
  const salt = randomBytes(16);
  const key = await scryptAsync(password, salt, 64);

  console.log(`scrypt:${salt.toString('base64url')}:${Buffer.from(key).toString('base64url')}`);
}
