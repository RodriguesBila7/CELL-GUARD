import { BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  DEVICE_CATALOG,
  DeviceIdentifierType,
  DevicePlatform,
  getHardwareIdentifierSpec,
  validateRealSerialNumber,
} from '@mobiguard/shared-types';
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
      service.normalizeSerialNumber('S/N: 48291/K8MP231733', {
        platform: DevicePlatform.ANDROID,
        brand: 'Redmi',
      }),
    ).toBe('48291/K8MP231733');

    expect(service.normalizeAndValidateImei('IMEI1: 864293064821958')).toBe(
      '864293064821958',
    );
  });

  it('recognizes explicit S/N patterns for every smartphone brand in DEVICE_CATALOG', () => {
    const sampleSerials: Record<string, string> = {
      Apple: 'F2LZK981P2Q4',
      Redmi: '48291/K8MP231733',
      Samsung: 'R58T419082K',
      Xiaomi: '39104/M2XN884120',
      POCO: '71920/P4CQ102938',
      Tecno: 'TG224810938471',
      Infinix: 'IN249182736451',
      Itel: 'IT239481029384',
      Huawei: '4TE7N21849012345',
      Honor: '8HN7P22910384712',
      Motorola: 'ZY22G48192',
      Google: '38141FDH200491',
      OPPO: 'OP847192038471',
      Realme: 'RM918273645192',
      OnePlus: 'OP738192047182',
      Vivo: 'VV581920384712',
      'Nokia / HMD': 'B2N948102948',
      Sony: 'QV77291',
      'Nothing / CMF': 'NT24891038291',
      ASUS: 'M5AXB001928374',
      'ZTE / Nubia': 'NX729J24019283',
      'TCL / Alcatel': 'TC8392019283',
      LG: '012KPTR819203',
      HTC: 'HT84W9102938',
      Lenovo: '8S5B20918273',
      Blackview: 'BV8900PRO240192',
      Doogee: 'DGV31PRO240918',
      Ulefone: 'UFARMOR2410928',
      'Oukitel / CAT': 'OKWP33PRO24091',
      Meizu: '81QAB9102938',
      BlackBerry: 'PRD63102938',
      Fairphone: 'FP5240918273',
    };

    for (const entry of DEVICE_CATALOG) {
      const spec = getHardwareIdentifierSpec(entry.platform, entry.brand);
      expect(spec.brandKey).not.toBe('generic');
      const sample = sampleSerials[entry.brand];
      expect(sample).toBeDefined();
      const validation = validateRealSerialNumber(
        sample,
        entry.platform,
        entry.brand,
      );
      expect(validation.valid).toBe(true);
      expect(validation.matchesBrandPattern).toBe(true);
      expect(
        service.normalizeSerialNumber(sample, {
          platform: entry.platform,
          brand: entry.brand,
        }),
      ).toBe(sample);
    }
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
