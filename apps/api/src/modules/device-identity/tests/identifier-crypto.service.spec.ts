import { BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DeviceIdentifierType } from '@mobiguard/shared-types';
import { IdentifierCryptoService } from '../services/identifier-crypto.service';

describe('IdentifierCryptoService', () => {
  const configService = {
    get: jest.fn((key: string, fallback: unknown) => {
      if (key === 'NODE_ENV') return 'test';
      if (key === 'DEVICE_IDENTIFIER_ENCRYPTION_KEY') {
        return 'test-device-identifier-master-key-32c';
      }
      return fallback;
    }),
  } as unknown as ConfigService;

  const service = new IdentifierCryptoService(configService);

  it('validates Luhn IMEI and encrypts/masks deterministically for blind lookup', () => {
    const normalized = service.normalizeAndValidateImei('490154-203237-518');
    expect(normalized).toBe('490154203237518');

    const protectedPayload = service.protectIdentifier(
      DeviceIdentifierType.IMEI,
      normalized!,
    );
    expect(protectedPayload.maskedValue).toBe('***********7518');
    expect(protectedPayload.lookupHash).toHaveLength(64);
    expect(protectedPayload.encryptedValue.startsWith('v1:')).toBe(true);
    expect(service.decryptIdentifier(protectedPayload.encryptedValue)).toBe(
      '490154203237518',
    );
  });

  it('returns null when IMEI is omitted or RESTRICTED on modern Android', () => {
    expect(service.normalizeAndValidateImei(undefined)).toBeNull();
    expect(service.normalizeAndValidateImei('RESTRICTED')).toBeNull();
    expect(service.normalizeSerialNumber('restricted')).toBeNull();
  });

  it('rejects malformed or invalid-Luhn IMEI numbers', () => {
    expect(() => service.normalizeAndValidateImei('490154203237519')).toThrow(
      BadRequestException,
    );
    expect(() => service.normalizeAndValidateImei('12345')).toThrow(
      BadRequestException,
    );
  });
});
