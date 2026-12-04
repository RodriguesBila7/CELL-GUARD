import { DevicePlatform } from './platforms';

export interface HardwareIdentifierSpec {
  platform: DevicePlatform;
  brandLabel: string;
  imeiPrefixHint: string;
  imeiPlaceholder: string;
  serialLengthLabel: string;
  serialPlaceholder: string;
  serialRegex: RegExp;
  lookupInstructions: string;
}

export interface ImeiValidationResult {
  isEmpty: boolean;
  valid: boolean;
  normalized: string | null;
  digitCount: number;
  tac: string | null;
  error: string | null;
}

export interface SerialValidationResult {
  isEmpty: boolean;
  valid: boolean;
  normalized: string | null;
  matchesBrandPattern: boolean;
  error: string | null;
  brandNote: string | null;
}

const KNOWN_DUMMY_IMEIS = new Set([
  '123456789012345',
  '012345678901237',
  '987654321098760',
  '987654321098765',
  '111111111111118',
]);

const KNOWN_DUMMY_SERIALS = new Set([
  'RESTRICTED',
  'UNKNOWN',
  'NONE',
  'NULL',
  'DEFAULT',
  'SERIAL',
  'SERIALNUMBER',
  'TEST1234',
  'TESTE1234',
  'DEMO1234',
  'FAKE1234',
  '01234567',
  '12345678',
  '0123456789',
  '1234567890',
  '9876543210',
  '98765432',
  '00001234',
  'ABCD1234',
]);

const BRAND_SPECS: Record<string, Omit<HardwareIdentifierSpec, 'platform'>> = {
  apple: {
    brandLabel: 'Apple (iOS)',
    imeiPrefixHint: 'TAC típica Apple: 35... (15 dígitos GSMA)',
    imeiPlaceholder: 'Formato 15 dígitos: 35XXXXXXXXXXXXX (*#06#)',
    serialLengthLabel: '10 a 12 caracteres alfanuméricos originais',
    serialPlaceholder: 'Formato Apple (10-12 car.): F2LXXXXXXX / H4GXXXXXXX',
    serialRegex: /^(?=.*\d)(?=.*[A-Z])[A-Z0-9]{10,12}$/,
    lookupInstructions:
      'No iPhone/iPad, marque *#06# ou abra Definições → Geral → Informações para copiar o IMEI original (15 dígitos) e o Número de Série Apple (10-12 car.).',
  },
  samsung: {
    brandLabel: 'Samsung',
    imeiPrefixHint: 'TAC típica Samsung: 35... (15 dígitos GSMA)',
    imeiPlaceholder: 'Formato 15 dígitos: 35XXXXXXXXXXXXX (*#06#)',
    serialLengthLabel: '11 caracteres alfanuméricos originais (ex.: R58...)',
    serialPlaceholder: 'Formato Samsung (11 car.): R58XXXXXXXX',
    serialRegex: /^(?=.*\d)[A-Z0-9]{11}$/,
    lookupInstructions:
      'Marque *#06# no teclado ou abra Definições → Acerca do telefone → Informação de estado para ler o IMEI real (15 dígitos) e Série Samsung (11 car.).',
  },
  redmi: {
    brandLabel: 'Redmi / Xiaomi',
    imeiPrefixHint: 'TAC comum Redmi/Xiaomi: 86... (15 dígitos GSMA)',
    imeiPlaceholder: 'Formato 15 dígitos: 86XXXXXXXXXXXXX (*#06#)',
    serialLengthLabel: '10 a 18 caracteres reais (aceita formato XXXXX/XXXXXXXXXX)',
    serialPlaceholder: 'Formato Redmi: 52XXX/W4NMXXXXXX ou 12-16 car.',
    serialRegex: /^(?=.*\d)[A-Z0-9]{10,18}$/,
    lookupInstructions:
      'Marque *#06# ou abra Definições → Sobre o telefone → Todas as especificações → Estado (ou etiqueta da caixa SN: XXXXX/XXXXXXXXXX).',
  },
  xiaomi: {
    brandLabel: 'Xiaomi',
    imeiPrefixHint: 'TAC comum Xiaomi: 86... (15 dígitos GSMA)',
    imeiPlaceholder: 'Formato 15 dígitos: 86XXXXXXXXXXXXX (*#06#)',
    serialLengthLabel: '10 a 18 caracteres reais (aceita formato XXXXX/XXXXXXXXXX)',
    serialPlaceholder: 'Formato Xiaomi: XXXXX/XXXXXXXXXX ou 12-16 car.',
    serialRegex: /^(?=.*\d)[A-Z0-9]{10,18}$/,
    lookupInstructions:
      'Marque *#06# ou abra Definições → Sobre o telefone → Todas as especificações → Estado (ou etiqueta da caixa SN).',
  },
  poco: {
    brandLabel: 'POCO (Xiaomi)',
    imeiPrefixHint: 'TAC comum POCO: 86... (15 dígitos GSMA)',
    imeiPlaceholder: 'Formato 15 dígitos: 86XXXXXXXXXXXXX (*#06#)',
    serialLengthLabel: '10 a 18 caracteres reais (aceita formato XXXXX/XXXXXXXXXX)',
    serialPlaceholder: 'Formato POCO: XXXXX/XXXXXXXXXX ou 12-16 car.',
    serialRegex: /^(?=.*\d)[A-Z0-9]{10,18}$/,
    lookupInstructions:
      'Marque *#06# ou abra Definições → Sobre o telefone → Todas as especificações → Estado (ou etiqueta da caixa SN).',
  },
  huawei: {
    brandLabel: 'Huawei',
    imeiPrefixHint: 'TAC comum Huawei: 86... (15 dígitos GSMA)',
    imeiPlaceholder: 'Formato 15 dígitos: 86XXXXXXXXXXXXX (*#06#)',
    serialLengthLabel: '16 caracteres alfanuméricos originais',
    serialPlaceholder: 'Formato Huawei (16 car.): 4TE7N21XXXXXXXXX',
    serialRegex: /^(?=.*\d)[A-Z0-9]{16}$/,
    lookupInstructions:
      'Marque *#06# ou abra Definições → Acerca do telefone → Estado para obter IMEI (15 dígitos) e S/N de 16 caracteres.',
  },
  honor: {
    brandLabel: 'Honor',
    imeiPrefixHint: 'TAC comum Honor: 86... (15 dígitos GSMA)',
    imeiPlaceholder: 'Formato 15 dígitos: 86XXXXXXXXXXXXX (*#06#)',
    serialLengthLabel: '16 caracteres alfanuméricos originais',
    serialPlaceholder: 'Formato Honor (16 car.): 4TE7N21XXXXXXXXX',
    serialRegex: /^(?=.*\d)[A-Z0-9]{16}$/,
    lookupInstructions:
      'Marque *#06# ou abra Definições → Acerca do telefone → Estado.',
  },
  motorola: {
    brandLabel: 'Motorola',
    imeiPrefixHint: 'TAC típica Motorola: 35... (15 dígitos GSMA)',
    imeiPlaceholder: 'Formato 15 dígitos: 35XXXXXXXXXXXXX (*#06#)',
    serialLengthLabel: '10 caracteres alfanuméricos (ex.: ZY22...)',
    serialPlaceholder: 'Formato Motorola (10 car.): ZY22XXXXXX',
    serialRegex: /^(?=.*\d)[A-Z0-9]{10}$/,
    lookupInstructions:
      'Marque *#06# ou abra Definições → Acerca do telefone → Modelo e hardware.',
  },
  google: {
    brandLabel: 'Google Pixel',
    imeiPrefixHint: 'TAC típica Google: 35... (15 dígitos GSMA)',
    imeiPlaceholder: 'Formato 15 dígitos: 35XXXXXXXXXXXXX (*#06#)',
    serialLengthLabel: '12 a 14 caracteres alfanuméricos originais',
    serialPlaceholder: 'Formato Pixel (12-14 car.): 38141FDHXXXXXX',
    serialRegex: /^(?=.*\d)[A-Z0-9]{12,14}$/,
    lookupInstructions:
      'Marque *#06# ou abra Definições → Acerca do telefone → Modelo e hardware.',
  },
  tecno: {
    brandLabel: 'Tecno',
    imeiPrefixHint: 'TAC comum Tecno: 35... / 86... (15 dígitos GSMA)',
    imeiPlaceholder: 'Formato 15 dígitos: 35XXXXXXXXXXXXX (*#06#)',
    serialLengthLabel: '12 a 16 caracteres alfanuméricos originais',
    serialPlaceholder: 'Formato Tecno (12-16 car.): TG22XXXXXXXXXX',
    serialRegex: /^(?=.*\d)[A-Z0-9]{12,16}$/,
    lookupInstructions:
      'Marque *#06# no teclado ou abra Definições → O meu telefone para copiar IMEI (15 dígitos) e Número de Série.',
  },
  infinix: {
    brandLabel: 'Infinix',
    imeiPrefixHint: 'TAC comum Infinix: 35... / 86... (15 dígitos GSMA)',
    imeiPlaceholder: 'Formato 15 dígitos: 35XXXXXXXXXXXXX (*#06#)',
    serialLengthLabel: '12 a 16 caracteres alfanuméricos originais',
    serialPlaceholder: 'Formato Infinix (12-16 car.): IN22XXXXXXXXXX',
    serialRegex: /^(?=.*\d)[A-Z0-9]{12,16}$/,
    lookupInstructions:
      'Marque *#06# no teclado ou abra Definições → O meu telefone.',
  },
  itel: {
    brandLabel: 'Itel',
    imeiPrefixHint: 'TAC comum Itel: 35... / 86... (15 dígitos GSMA)',
    imeiPlaceholder: 'Formato 15 dígitos: 35XXXXXXXXXXXXX (*#06#)',
    serialLengthLabel: '12 a 16 caracteres alfanuméricos originais',
    serialPlaceholder: 'Formato Itel (12-16 car.): IT22XXXXXXXXXX',
    serialRegex: /^(?=.*\d)[A-Z0-9]{12,16}$/,
    lookupInstructions:
      'Marque *#06# no teclado ou abra Definições → Sistema → Acerca do telefone.',
  },
  oppo: {
    brandLabel: 'OPPO',
    imeiPrefixHint: 'TAC comum OPPO: 86... (15 dígitos GSMA)',
    imeiPlaceholder: 'Formato 15 dígitos: 86XXXXXXXXXXXXX (*#06#)',
    serialLengthLabel: '12 a 16 caracteres alfanuméricos originais',
    serialPlaceholder: 'Formato OPPO (12-16 car.): OP84XXXXXXXXXX',
    serialRegex: /^(?=.*\d)[A-Z0-9]{12,16}$/,
    lookupInstructions:
      'Marque *#06# ou abra Definições → Sobre o dispositivo → Estado.',
  },
  realme: {
    brandLabel: 'Realme',
    imeiPrefixHint: 'TAC comum Realme: 86... (15 dígitos GSMA)',
    imeiPlaceholder: 'Formato 15 dígitos: 86XXXXXXXXXXXXX (*#06#)',
    serialLengthLabel: '12 a 16 caracteres alfanuméricos originais',
    serialPlaceholder: 'Formato Realme (12-16 car.): RM91XXXXXXXXXX',
    serialRegex: /^(?=.*\d)[A-Z0-9]{12,16}$/,
    lookupInstructions:
      'Marque *#06# ou abra Definições → Acerca do dispositivo → Estado.',
  },
  oneplus: {
    brandLabel: 'OnePlus',
    imeiPrefixHint: 'TAC comum OnePlus: 86... (15 dígitos GSMA)',
    imeiPlaceholder: 'Formato 15 dígitos: 86XXXXXXXXXXXXX (*#06#)',
    serialLengthLabel: '12 a 16 caracteres alfanuméricos originais',
    serialPlaceholder: 'Formato OnePlus (12-16 car.): OP73XXXXXXXXXX',
    serialRegex: /^(?=.*\d)[A-Z0-9]{12,16}$/,
    lookupInstructions:
      'Marque *#06# ou abra Definições → Acerca do dispositivo → Estado.',
  },
  vivo: {
    brandLabel: 'Vivo',
    imeiPrefixHint: 'TAC comum Vivo: 86... (15 dígitos GSMA)',
    imeiPlaceholder: 'Formato 15 dígitos: 86XXXXXXXXXXXXX (*#06#)',
    serialLengthLabel: '12 a 16 caracteres alfanuméricos originais',
    serialPlaceholder: 'Formato Vivo (12-16 car.): VV58XXXXXXXXXX',
    serialRegex: /^(?=.*\d)[A-Z0-9]{12,16}$/,
    lookupInstructions:
      'Marque *#06# ou abra Definições → Acerca do telefone → Estado.',
  },
};

export function getHardwareIdentifierSpec(
  platform: DevicePlatform,
  brand: string,
): HardwareIdentifierSpec {
  const key = brand.trim().toLowerCase();
  if (platform === DevicePlatform.IOS || key === 'apple') {
    return { platform, ...BRAND_SPECS.apple };
  }

  for (const [specKey, spec] of Object.entries(BRAND_SPECS)) {
    if (key === specKey || key.includes(specKey)) {
      return { platform, ...spec };
    }
  }

  return {
    platform,
    brandLabel: brand.trim() || 'Fabricante Android',
    imeiPrefixHint: 'IMEI GSMA original de 15 dígitos reais (*#06#)',
    imeiPlaceholder: 'Formato 15 dígitos: 35XXXXXXXXXXXXX (*#06#)',
    serialLengthLabel: '8 a 24 caracteres alfanuméricos reais com dígitos',
    serialPlaceholder: 'Formato fábrica (8-24 car.): Ex. SN3948102948',
    serialRegex: /^(?=.*\d)[A-Z0-9]{8,24}$/,
    lookupInstructions:
      'Marque *#06# no teclado do telemóvel ou consulte Definições → Acerca do telefone / caixa original para obter os dígitos reais.',
  };
}

export function passesImeiLuhn(digits15: string): boolean {
  if (!/^\d{15}$/.test(digits15)) {
    return false;
  }
  let sum = 0;
  for (let i = 0; i < digits15.length; i += 1) {
    let digit = Number(digits15[digits15.length - 1 - i]);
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

export function computeImeiLuhnDigit(first14Digits: string): string | null {
  if (!/^\d{14}$/.test(first14Digits)) {
    return null;
  }
  let sum = 0;
  for (let i = 0; i < 14; i += 1) {
    let digit = Number(first14Digits[13 - i]);
    if (i % 2 === 0) {
      digit *= 2;
      if (digit > 9) {
        digit -= 9;
      }
    }
    sum += digit;
  }
  return String((10 - (sum % 10)) % 10);
}

export function validateRealImei(rawImei?: string | null): ImeiValidationResult {
  if (!rawImei) {
    return {
      isEmpty: true,
      valid: true,
      normalized: null,
      digitCount: 0,
      tac: null,
      error: null,
    };
  }

  const compact = rawImei.replace(/[\s-]/g, '').trim();
  if (!compact || compact.toUpperCase() === 'RESTRICTED') {
    return {
      isEmpty: true,
      valid: true,
      normalized: null,
      digitCount: 0,
      tac: null,
      error: null,
    };
  }

  if (!/^\d+$/.test(compact)) {
    return {
      isEmpty: false,
      valid: false,
      normalized: null,
      digitCount: compact.replace(/\D/g, '').length,
      tac: null,
      error: 'O IMEI original deve conter apenas dígitos numéricos reais (0–9).',
    };
  }

  if (compact.length !== 15) {
    return {
      isEmpty: false,
      valid: false,
      normalized: null,
      digitCount: compact.length,
      tac: null,
      error: `IMEI incompleto (${compact.length}/15 dígitos). Marque *#06# para ler os 15 dígitos completos.`,
    };
  }

  if (/^(\d)\1{14}$/.test(compact) || KNOWN_DUMMY_IMEIS.has(compact) || compact.startsWith('00')) {
    return {
      isEmpty: false,
      valid: false,
      normalized: null,
      digitCount: 15,
      tac: null,
      error: 'IMEI fictício ou inválido. Introduza um IMEI real emitido por fabricante (TAC GSMA válido).',
    };
  }

  if (!passesImeiLuhn(compact)) {
    return {
      isEmpty: false,
      valid: false,
      normalized: null,
      digitCount: 15,
      tac: compact.slice(0, 8),
      error: 'Dígito de controlo (Luhn) inválido. Verifique se copiou todos os 15 dígitos correctos do telemóvel.',
    };
  }

  return {
    isEmpty: false,
    valid: true,
    normalized: compact,
    digitCount: 15,
    tac: compact.slice(0, 8),
    error: null,
  };
}

export function validateRealSerialNumber(
  rawSerial?: string | null,
  platform: DevicePlatform = DevicePlatform.ANDROID,
  brand = '',
): SerialValidationResult {
  if (!rawSerial) {
    return {
      isEmpty: true,
      valid: true,
      normalized: null,
      matchesBrandPattern: true,
      error: null,
      brandNote: null,
    };
  }

  const trimmedUpper = rawSerial.trim().toUpperCase();
  if (
    !trimmedUpper ||
    trimmedUpper === 'RESTRICTED' ||
    trimmedUpper === 'UNKNOWN'
  ) {
    return {
      isEmpty: true,
      valid: true,
      normalized: null,
      matchesBrandPattern: true,
      error: null,
      brandNote: null,
    };
  }

  const normalized = trimmedUpper.replace(/\s+/g, '');
  if (
    !/^[A-Z0-9/_-]{8,32}$/.test(normalized) ||
    normalized.startsWith('/') ||
    normalized.endsWith('/') ||
    normalized.includes('//')
  ) {
    return {
      isEmpty: false,
      valid: false,
      normalized: null,
      matchesBrandPattern: false,
      error:
        'Número de série inválido. Um número de série original de telemóvel tem entre 8 e 32 caracteres alfanuméricos reais (ex.: 12345/AB67890123).',
      brandNote: null,
    };
  }

  const alnumOnly = normalized.replace(/[-_/]/g, '');
  if (
    alnumOnly.length < 8 ||
    !/\d/.test(alnumOnly) ||
    /^([A-Z0-9])\1+$/.test(alnumOnly) ||
    KNOWN_DUMMY_SERIALS.has(alnumOnly)
  ) {
    return {
      isEmpty: false,
      valid: false,
      normalized: null,
      matchesBrandPattern: false,
      error:
        'Número de série fictício ou incompleto. Deve conter dígitos reais do fabricante (mínimo 8 caracteres, sem sequências repetidas).',
      brandNote: null,
    };
  }

  const spec = getHardwareIdentifierSpec(platform, brand);
  const matchesBrandPattern = spec.serialRegex.test(alnumOnly);
  const brandNote = matchesBrandPattern
    ? `Compatível com padrão ${spec.brandLabel} (${alnumOnly.length} car.)`
    : `Formato típico ${spec.brandLabel}: ${spec.serialLengthLabel} (actual: ${alnumOnly.length} car.)`;

  return {
    isEmpty: false,
    valid: true,
    normalized,
    matchesBrandPattern,
    error: null,
    brandNote,
  };
}
