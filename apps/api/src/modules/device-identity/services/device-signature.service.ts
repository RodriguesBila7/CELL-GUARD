import { createHash, createPublicKey, KeyObject, verify } from 'node:crypto';
import { BadRequestException, Injectable } from '@nestjs/common';
import { DeviceKeyAlgorithm } from '@mobiguard/shared-types';

export interface ValidatedPublicKey {
  canonicalPem: string;
  fingerprintSha256: string;
}

@Injectable()
export class DeviceSignatureService {
  validateAndNormalizePublicKey(
    publicKeyPem: string,
    algorithm: DeviceKeyAlgorithm,
  ): ValidatedPublicKey {
    let keyObject: KeyObject;
    try {
      keyObject = createPublicKey(publicKeyPem.trim());
    } catch {
      throw new BadRequestException(
        'Invalid public key PEM. Provide a valid SPKI PEM public key.',
      );
    }

    if (keyObject.type !== 'public') {
      throw new BadRequestException('Provided key must be a public key');
    }

    if (algorithm === DeviceKeyAlgorithm.ECDSA_P256) {
      if (
        keyObject.asymmetricKeyType !== 'ec' ||
        keyObject.asymmetricKeyDetails?.namedCurve !== 'prime256v1'
      ) {
        throw new BadRequestException(
          'ECDSA_P256 requires a prime256v1 (secp256r1) public key',
        );
      }
    } else if (algorithm === DeviceKeyAlgorithm.RSA_2048) {
      if (
        keyObject.asymmetricKeyType !== 'rsa' ||
        (keyObject.asymmetricKeyDetails?.modulusLength ?? 0) < 2048
      ) {
        throw new BadRequestException(
          'RSA_2048 requires an RSA public key of at least 2048 bits',
        );
      }
    }

    const canonicalPem = keyObject.export({
      type: 'spki',
      format: 'pem',
    }) as string;
    const spkiDer = keyObject.export({
      type: 'spki',
      format: 'der',
    }) as Buffer;
    const fingerprintSha256 = createHash('sha256')
      .update(spkiDer)
      .digest('hex');

    return { canonicalPem, fingerprintSha256 };
  }

  buildCanonicalChallengePayload(
    deviceCode: string,
    keyVersion: number,
    nonce: string,
    timestamp: string,
  ): string {
    return `mobiguard:v1:${deviceCode}:${keyVersion}:${nonce}:${timestamp}`;
  }

  verifyChallengeSignature(input: {
    publicKeyPem: string;
    payload: string;
    signatureBase64: string;
  }): boolean {
    try {
      const keyObject = createPublicKey(input.publicKeyPem);
      const signature = Buffer.from(input.signatureBase64, 'base64');
      if (signature.length === 0) {
        return false;
      }
      return verify(
        'sha256',
        Buffer.from(input.payload, 'utf8'),
        keyObject,
        signature,
      );
    } catch {
      return false;
    }
  }
}
