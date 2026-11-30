import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  hkdfSync,
  randomBytes,
} from 'node:crypto';
import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DeviceIdentifierType } from '@mobiguard/shared-types';

export interface ProtectedIdentifierPayload {
  identifierType: DeviceIdentifierType;
  encryptedValue: string;
  lookupHash: string;
  maskedValue: string;
}

@Injectable()
export class IdentifierCryptoService {
  private readonly aesKey: Buffer;
  private readonly hmacKey: Buffer;

  constructor(configService: ConfigService) {
    const nodeEnv = configService.get<string>('NODE_ENV', 'development');
    const configured = configService.get<string>(
      'DEVICE_IDENTIFIER_ENCRYPTION_KEY',
      '',
    );

    if (nodeEnv === 'production' && configured.length < 32) {
      throw new Error(
        'DEVICE_IDENTIFIER_ENCRYPTION_KEY must be at least 32 characters in production.',
      );
    }

    const masterSecret =
      configured.length >= 32
        ? Buffer.from(configured, 'utf8')
        : randomBytes(32);

    this.aesKey = Buffer.from(
      hkdfSync(
        'sha256',
        masterSecret,
        Buffer.from('mobiguard-device-identifiers-v1', 'utf8'),
        Buffer.from('aes-256-gcm', 'utf8'),
        32,
      ),
    );

    this.hmacKey = Buffer.from(
      hkdfSync(
        'sha256',
        masterSecret,
        Buffer.from('mobiguard-device-identifiers-v1', 'utf8'),
        Buffer.from('hmac-sha256-lookup', 'utf8'),
        32,
      ),
    );
  }

  normalizeAndValidateImei(rawImei?: string | null): string | null {
    if (!rawImei) {
      return null;
    }

    const compact = rawImei.replace(/[\s-]/g, '').trim();
    if (!compact || compact.toUpperCase() === 'RESTRICTED') {
      return null;
    }

    if (!/^\d{15}$/.test(compact) || !this.passesLuhnCheck(compact)) {
      throw new BadRequestException(
        'Invalid IMEI format. Provide a valid 15-digit IMEI or omit when restricted by Android.',
      );
    }

    return compact;
  }

  normalizeSerialNumber(rawSerial?: string | null): string | null {
    if (!rawSerial) {
      return null;
    }

    const normalized = rawSerial.trim().toUpperCase();
    if (
      !normalized ||
      normalized === 'RESTRICTED' ||
      normalized === 'UNKNOWN'
    ) {
      return null;
    }

    if (!/^[A-Z0-9_-]{4,64}$/.test(normalized)) {
      throw new BadRequestException(
        'Invalid serial number format (expected 4-64 alphanumeric characters).',
      );
    }

    return normalized;
  }

  protectIdentifier(
    identifierType: DeviceIdentifierType,
    plaintext: string,
  ): ProtectedIdentifierPayload {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.aesKey, iv);
    const ciphertext = Buffer.concat([
      cipher.update(plaintext, 'utf8'),
      cipher.final(),
    ]);
    const authTag = cipher.getAuthTag();

    const encryptedValue = [
      'v1',
      iv.toString('base64url'),
      authTag.toString('base64url'),
      ciphertext.toString('base64url'),
    ].join(':');

    const lookupHash = createHmac('sha256', this.hmacKey)
      .update(`${identifierType}:${plaintext}`)
      .digest('hex');

    const visibleTail = plaintext.slice(-4);
    const maskedPrefix = '*'.repeat(Math.max(4, plaintext.length - 4));

    return {
      identifierType,
      encryptedValue,
      lookupHash,
      maskedValue: `${maskedPrefix}${visibleTail}`,
    };
  }

  decryptIdentifier(encryptedValue: string): string {
    const [version, ivB64, tagB64, dataB64] = encryptedValue.split(':');
    if (version !== 'v1' || !ivB64 || !tagB64 || !dataB64) {
      throw new Error('Unsupported encrypted identifier format');
    }

    const decipher = createDecipheriv(
      'aes-256-gcm',
      this.aesKey,
      Buffer.from(ivB64, 'base64url'),
    );
    decipher.setAuthTag(Buffer.from(tagB64, 'base64url'));

    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataB64, 'base64url')),
      decipher.final(),
    ]);
    return decrypted.toString('utf8');
  }

  private passesLuhnCheck(digits: string): boolean {
    let sum = 0;
    for (let i = 0; i < digits.length; i += 1) {
      let digit = Number(digits[digits.length - 1 - i]);
      if (i % 2 === 1) {
        digit *= 2;
        if (digit > 9) {
          digit -= 9;
        }
      }
      sum += digit;
    }
    return sum % 10 === 0;
  }
}
