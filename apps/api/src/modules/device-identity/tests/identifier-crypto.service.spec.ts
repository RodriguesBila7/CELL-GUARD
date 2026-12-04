import { BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DeviceIdentifierType, DevicePlatform } from '@mobiguard/shared-types';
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

    const xiaomiImei = service.normalizeAndValidateImei('864293064821958');
    expect(xiaomiImei).toBe('864293064821958');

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

  it('validates real manufacturer serial numbers for Apple, Samsung, and Redmi', () => {
    expect(
      service.normalizeSerialNumber('f2lzk981p2q4', {
        platform: DevicePlatform.IOS,
        brand: 'Apple',
      }),
    ).toBe('F2LZK981P2Q4');

    expect(
      service.normalizeSerialNumber('r58t419082k', {
        platform: DevicePlatform.ANDROID,
        brand: 'Samsung',
      }),
    ).toBe('R58T419082K');

    expect(
      service.normalizeSerialNumber('482910538294', {
        platform: DevicePlatform.ANDROID,
        brand: 'Redmi',
      }),
    ).toBe('482910538294');

    expect(
      service.normalizeSerialNumber('48291/K8MP231733', {
        platform: DevicePlatform.ANDROID,
        brand: 'Redmi',
      }),
    ).toBe('48291/K8MP231733');
  });

  it('returns null when IMEI is omitted or RESTRICTED on modern Android', () => {
    expect(service.normalizeAndValidateImei(undefined)).toBeNull();
    expect(service.normalizeAndValidateImei('RESTRICTED')).toBeNull();
    expect(service.normalizeSerialNumber('restricted')).toBeNull();
  });

  it('rejects malformed, repeated, dummy, or invalid-Luhn IMEIs and fake serial numbers', () => {
    expect(() => service.normalizeAndValidateImei('490154203237519')).toThrow(
      BadRequestException,
    );
    expect(() => service.normalizeAndValidateImei('000000000000000')).toThrow(
      BadRequestException,
    );
    expect(() => service.normalizeAndValidateImei('123456789012345')).toThrow(
      BadRequestException,
    );
    expect(() => service.normalizeAndValidateImei('12345')).toThrow(
      BadRequestException,
    );
    expect(() => service.normalizeSerialNumber('12345678')).toThrow(
      BadRequestException,
    );
    expect(() => service.normalizeSerialNumber('AAAAAAAA')).toThrow(
      BadRequestException,
    );
    expect(() => service.normalizeSerialNumber('TEST1234')).toThrow(
      BadRequestException,
    );
    expect(() => service.normalizeSerialNumber('ABC123')).toThrow(
      BadRequestException,
    );
    expect(() => service.normalizeSerialNumber('/W4NM231733')).toThrow(
      BadRequestException,
    );
    expect(() => service.normalizeSerialNumber('48291//K8MP231733')).toThrow(
      BadRequestException,
    );
  });
});
