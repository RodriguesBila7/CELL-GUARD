import { generateKeyPairSync, sign } from 'node:crypto';
import { BadRequestException } from '@nestjs/common';
import { DeviceKeyAlgorithm } from '@mobiguard/shared-types';
import { DeviceSignatureService } from '../services/device-signature.service';

describe('DeviceSignatureService', () => {
  const service = new DeviceSignatureService();

  it('validates an ECDSA P-256 public key and verifies signed challenges', () => {
    const { publicKey, privateKey } = generateKeyPairSync('ec', {
      namedCurve: 'prime256v1',
    });
    const publicKeyPem = publicKey.export({
      type: 'spki',
      format: 'pem',
    }) as string;

    const normalized = service.validateAndNormalizePublicKey(
      publicKeyPem,
      DeviceKeyAlgorithm.ECDSA_P256,
    );
    expect(normalized.fingerprintSha256).toHaveLength(64);

    const payload = service.buildCanonicalChallengePayload(
      'MG-12345678',
      1,
      'nonce-abc',
      '2026-11-30T12:00:00.000Z',
    );
    const signatureBase64 = sign(
      'sha256',
      Buffer.from(payload, 'utf8'),
      privateKey,
    ).toString('base64');

    expect(
      service.verifyChallengeSignature({
        publicKeyPem: normalized.canonicalPem,
        payload,
        signatureBase64,
      }),
    ).toBe(true);

    expect(
      service.verifyChallengeSignature({
        publicKeyPem: normalized.canonicalPem,
        payload: `${payload}-tampered`,
        signatureBase64,
      }),
    ).toBe(false);
  });

  it('rejects non-P256 EC curves when ECDSA_P256 is requested', () => {
    const { publicKey } = generateKeyPairSync('ec', {
      namedCurve: 'secp384r1',
    });
    const publicKeyPem = publicKey.export({
      type: 'spki',
      format: 'pem',
    }) as string;

    expect(() =>
      service.validateAndNormalizePublicKey(
        publicKeyPem,
        DeviceKeyAlgorithm.ECDSA_P256,
      ),
    ).toThrow(BadRequestException);
  });
});
