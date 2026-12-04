const AGENT_STORAGE_PREFIX = 'mobiguard.phone_agent.v1.';

export interface StoredPhoneAgentIdentity {
  deviceId: string;
  deviceCode: string;
  keyVersion: number;
  publicKeyPem: string;
  privateJwk: JsonWebKey;
  publicJwk: JsonWebKey;
  deviceAccessToken?: string;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function spkiBufferToPem(spki: ArrayBuffer): string {
  const b64 = bytesToBase64(new Uint8Array(spki));
  const lines = b64.match(/.{1,64}/g)?.join('\n') ?? b64;
  return `-----BEGIN PUBLIC KEY-----\n${lines}\n-----END PUBLIC KEY-----`;
}

function encodeDerInteger(raw: Uint8Array): Uint8Array {
  let start = 0;
  while (start < raw.length - 1 && raw[start] === 0) {
    start += 1;
  }
  const sliced = raw.slice(start);
  const needsLeadingZero = (sliced[0] & 0x80) !== 0;
  const contentLen = sliced.length + (needsLeadingZero ? 1 : 0);
  const out = new Uint8Array(2 + contentLen);
  out[0] = 0x02;
  out[1] = contentLen;
  if (needsLeadingZero) {
    out[2] = 0x00;
    out.set(sliced, 3);
  } else {
    out.set(sliced, 2);
  }
  return out;
}

/**
 * WebCrypto ECDSA P-256 outputs IEEE P1363 (64 bytes r||s); Node crypto.verify expects ASN.1 DER.
 */
export function convertP1363ToDer(p1363Signature: ArrayBuffer): string {
  const bytes = new Uint8Array(p1363Signature);
  if (bytes.length !== 64) {
    throw new Error('Unexpected P-256 signature length');
  }
  const rDer = encodeDerInteger(bytes.slice(0, 32));
  const sDer = encodeDerInteger(bytes.slice(32, 64));
  const totalLen = rDer.length + sDer.length;
  const der = new Uint8Array(2 + totalLen);
  der[0] = 0x30;
  der[1] = totalLen;
  der.set(rDer, 2);
  der.set(sDer, 2 + rDer.length);
  return bytesToBase64(der);
}

export function loadStoredAgentIdentity(
  deviceId: string,
): StoredPhoneAgentIdentity | null {
  try {
    const raw = localStorage.getItem(`${AGENT_STORAGE_PREFIX}${deviceId}`);
    if (!raw) return null;
    return JSON.parse(raw) as StoredPhoneAgentIdentity;
  } catch {
    return null;
  }
}

export function saveStoredAgentIdentity(
  identity: StoredPhoneAgentIdentity,
): void {
  localStorage.setItem(
    `${AGENT_STORAGE_PREFIX}${identity.deviceId}`,
    JSON.stringify(identity),
  );
}

export async function generateEcdsaP256Identity(): Promise<{
  publicKeyPem: string;
  privateJwk: JsonWebKey;
  publicJwk: JsonWebKey;
}> {
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    throw new Error(
      'WebCrypto API requer HTTPS ou localhost para gerar a identidade criptográfica do telemóvel.',
    );
  }

  const keyPair = await crypto.subtle.generateKey(
    { name: 'ECDSA', namedCurve: 'P-256' },
    true,
    ['sign', 'verify'],
  );

  const [spki, privateJwk, publicJwk] = await Promise.all([
    crypto.subtle.exportKey('spki', keyPair.publicKey),
    crypto.subtle.exportKey('jwk', keyPair.privateKey),
    crypto.subtle.exportKey('jwk', keyPair.publicKey),
  ]);

  return {
    publicKeyPem: spkiBufferToPem(spki),
    privateJwk,
    publicJwk,
  };
}

export async function signChallengeCanonicalPayload(
  privateJwk: JsonWebKey,
  canonicalPayload: string,
): Promise<string> {
  const privateKey = await crypto.subtle.importKey(
    'jwk',
    privateJwk,
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign'],
  );
  const encoded = new TextEncoder().encode(canonicalPayload);
  const signature = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    privateKey,
    encoded,
  );
  return convertP1363ToDer(signature);
}
