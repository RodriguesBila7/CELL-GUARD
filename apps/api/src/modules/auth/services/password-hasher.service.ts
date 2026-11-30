import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { Injectable } from '@nestjs/common';

const scryptAsync = promisify(scrypt);
const KEY_LENGTH = 64;

@Injectable()
export class PasswordHasherService {
  async hash(plainText: string): Promise<string> {
    const salt = randomBytes(16).toString('hex');
    const derived = (await scryptAsync(plainText, salt, KEY_LENGTH)) as Buffer;
    return `scrypt$${salt}$${derived.toString('hex')}`;
  }

  async verify(plainText: string, storedHash: string): Promise<boolean> {
    const parts = storedHash.split('$');
    if (parts.length !== 3 || parts[0] !== 'scrypt') {
      return false;
    }

    const [, salt, expectedHex] = parts;
    const expectedBuffer = Buffer.from(expectedHex, 'hex');
    const derived = (await scryptAsync(
      plainText,
      salt,
      expectedBuffer.length,
    )) as Buffer;

    if (derived.length !== expectedBuffer.length) {
      return false;
    }

    return timingSafeEqual(derived, expectedBuffer);
  }
}
