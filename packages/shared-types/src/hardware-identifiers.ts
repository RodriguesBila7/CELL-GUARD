import { DevicePlatform } from './platforms';

export interface HardwareIdentifierSpec {
  platform: DevicePlatform;
  brandKey: string;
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
  'NOTAVAILABLE',
  'UNAVAILABLE',
  'TOBEDEFINED',
  'TEST1234',
  'TESTE1234',
  'DEMO1234',
  'FAKE1234',
  'SAMPLE12',
  '0123456',
  '1234567',
  '01234567',
  '12345678',
  '0123456789',
  '1234567890',
  '9876543210',
  '98765432',
  '9876543',
  '00001234',
  '11112222',
  'ABCD1234',
  'ABCDEFG',
  'ABCDEFGH',
]);

interface BrandSpecDefinition {
  brandKey: string;
  aliases: readonly string[];
  platform: DevicePlatform;
  brandLabel: string;
  imeiPrefixHint: string;
  imeiPlaceholder: string;
  serialLengthLabel: string;
  serialPlaceholder: string;
  serialRegex: RegExp;
  lookupInstructions: string;
}

function androidBrandSpec(input: {
  brandKey: string;
  aliases: readonly string[];
  brandLabel: string;
  tacHint?: string;
  serialLengthLabel: string;
  serialPlaceholder: string;
  minLen?: number;
  maxLen?: number;
  lookupInstructions?: string;
}): BrandSpecDefinition {
  const tac = input.tacHint ?? '86... / 35...';
  const minLen = input.minLen ?? 8;
  const maxLen = input.maxLen ?? 24;
  return {
    brandKey: input.brandKey,
    aliases: input.aliases,
    platform: DevicePlatform.ANDROID,
    brandLabel: input.brandLabel,
    imeiPrefixHint: `TAC comum ${input.brandLabel}: ${tac} (15 dígitos GSMA)`,
    imeiPlaceholder: `Formato 15 dígitos (${tac}): *#06#`,
    serialLengthLabel: input.serialLengthLabel,
    serialPlaceholder: input.serialPlaceholder,
    serialRegex: new RegExp(`^(?=.*\\d)[A-Z0-9]{${minLen},${maxLen}}$`),
    lookupInstructions:
      input.lookupInstructions ??
      'Marque *#06# ou abra Definições → Acerca do telefone → Estado / Informações de hardware para copiar IMEI e S/N originais.',
  };
}

const BRAND_SPEC_LIST: readonly BrandSpecDefinition[] = [
  {
    brandKey: 'apple',
    aliases: ['apple', 'iphone', 'ipad'],
    platform: DevicePlatform.IOS,
    brandLabel: 'Apple (iOS)',
    imeiPrefixHint: 'TAC típica Apple: 35... (15 dígitos GSMA)',
    imeiPlaceholder: 'Formato 15 dígitos: 35XXXXXXXXXXXXX (*#06#)',
    serialLengthLabel: '10 a 12 caracteres alfanuméricos originais',
    serialPlaceholder: 'Formato Apple (10-12 car.): F2LXXXXXXX / H4GXXXXXXX',
    serialRegex: /^(?=.*\d)(?=.*[A-Z])[A-Z0-9]{10,12}$/,
    lookupInstructions:
      'No iPhone/iPad, marque *#06# ou abra Definições → Geral → Informações para copiar o IMEI original (15 dígitos) e o S/N Apple (10-12 car.).',
  },
  androidBrandSpec({
    brandKey: 'redmi',
    aliases: ['redmi'],
    brandLabel: 'Redmi',
    tacHint: '86...',
    serialLengthLabel: '8 a 20 caracteres reais (aceita formato SKU/Série com /)',
    serialPlaceholder: 'Formato Redmi: XXXXX/XXXXXXXXXX ou 12-16 car.',
    minLen: 8,
    maxLen: 20,
    lookupInstructions:
      'Marque *#06# ou abra Definições → Sobre o telefone → Todas as especificações → Estado (ou etiqueta da caixa S/N: XXXXX/XXXXXXXXXX).',
  }),
  androidBrandSpec({
    brandKey: 'samsung',
    aliases: ['samsung', 'galaxy'],
    brandLabel: 'Samsung',
    tacHint: '35...',
    serialLengthLabel: '10 a 15 caracteres alfanuméricos (padrão Galaxy: 11 car. R58...)',
    serialPlaceholder: 'Formato Samsung (11 car.): R58XXXXXXXX',
    minLen: 10,
    maxLen: 15,
    lookupInstructions:
      'Marque *#06# no teclado ou abra Definições → Acerca do telefone → Informação de estado para ler o IMEI real e S/N Samsung.',
  }),
  androidBrandSpec({
    brandKey: 'xiaomi',
    aliases: ['xiaomi'],
    brandLabel: 'Xiaomi',
    tacHint: '86...',
    serialLengthLabel: '8 a 20 caracteres reais (aceita formato SKU/Série com /)',
    serialPlaceholder: 'Formato Xiaomi: XXXXX/XXXXXXXXXX ou 12-16 car.',
    minLen: 8,
    maxLen: 20,
    lookupInstructions:
      'Marque *#06# ou abra Definições → Sobre o telefone → Todas as especificações → Estado (ou etiqueta da caixa S/N).',
  }),
  androidBrandSpec({
    brandKey: 'poco',
    aliases: ['poco'],
    brandLabel: 'POCO',
    tacHint: '86...',
    serialLengthLabel: '8 a 20 caracteres reais (aceita formato SKU/Série com /)',
    serialPlaceholder: 'Formato POCO: XXXXX/XXXXXXXXXX ou 12-16 car.',
    minLen: 8,
    maxLen: 20,
    lookupInstructions:
      'Marque *#06# ou abra Definições → Sobre o telefone → Todas as especificações → Estado (ou etiqueta da caixa S/N).',
  }),
  androidBrandSpec({
    brandKey: 'tecno',
    aliases: ['tecno'],
    brandLabel: 'Tecno',
    tacHint: '35... / 86...',
    serialLengthLabel: '10 a 24 caracteres alfanuméricos originais',
    serialPlaceholder: 'Formato Tecno (12-20 car.): TGXXXXXXXXXXXX',
    minLen: 10,
    maxLen: 24,
    lookupInstructions:
      'Marque *#06# no teclado ou abra Definições → O meu telefone para copiar IMEI (15 dígitos) e S/N original.',
  }),
  androidBrandSpec({
    brandKey: 'infinix',
    aliases: ['infinix'],
    brandLabel: 'Infinix',
    tacHint: '35... / 86...',
    serialLengthLabel: '10 a 24 caracteres alfanuméricos originais',
    serialPlaceholder: 'Formato Infinix (12-20 car.): INXXXXXXXXXXXX',
    minLen: 10,
    maxLen: 24,
    lookupInstructions:
      'Marque *#06# no teclado ou abra Definições → O meu telefone.',
  }),
  androidBrandSpec({
    brandKey: 'itel',
    aliases: ['itel'],
    brandLabel: 'Itel',
    tacHint: '35... / 86...',
    serialLengthLabel: '10 a 24 caracteres alfanuméricos originais',
    serialPlaceholder: 'Formato Itel (12-20 car.): ITXXXXXXXXXXXX',
    minLen: 10,
    maxLen: 24,
    lookupInstructions:
      'Marque *#06# no teclado ou abra Definições → Sistema → Acerca do telefone.',
  }),
  androidBrandSpec({
    brandKey: 'huawei',
    aliases: ['huawei'],
    brandLabel: 'Huawei',
    tacHint: '86...',
    serialLengthLabel: '10 a 20 caracteres originais (padrão Huawei: 16 car.)',
    serialPlaceholder: 'Formato Huawei (16 car.): 4TE7N21XXXXXXXXX',
    minLen: 10,
    maxLen: 20,
    lookupInstructions:
      'Marque *#06# ou abra Definições → Acerca do telefone → Estado para obter IMEI (15 dígitos) e S/N Huawei.',
  }),
  androidBrandSpec({
    brandKey: 'honor',
    aliases: ['honor'],
    brandLabel: 'Honor',
    tacHint: '86...',
    serialLengthLabel: '10 a 20 caracteres originais (padrão Honor: 16 car.)',
    serialPlaceholder: 'Formato Honor (16 car.): 4TE7N21XXXXXXXXX',
    minLen: 10,
    maxLen: 20,
    lookupInstructions:
      'Marque *#06# ou abra Definições → Acerca do telefone → Estado.',
  }),
  androidBrandSpec({
    brandKey: 'motorola',
    aliases: ['motorola', 'moto'],
    brandLabel: 'Motorola',
    tacHint: '35...',
    serialLengthLabel: '8 a 16 caracteres originais (padrão Motorola: 10 car. ZY...)',
    serialPlaceholder: 'Formato Motorola (10 car.): ZY22XXXXXX',
    minLen: 8,
    maxLen: 16,
    lookupInstructions:
      'Marque *#06# ou abra Definições → Acerca do telefone → Modelo e hardware.',
  }),
  androidBrandSpec({
    brandKey: 'google',
    aliases: ['google', 'pixel'],
    brandLabel: 'Google Pixel',
    tacHint: '35...',
    serialLengthLabel: '10 a 16 caracteres alfanuméricos originais',
    serialPlaceholder: 'Formato Pixel (12-14 car.): 38141FDHXXXXXX',
    minLen: 10,
    maxLen: 16,
    lookupInstructions:
      'Marque *#06# ou abra Definições → Acerca do telefone → Modelo e hardware.',
  }),
  androidBrandSpec({
    brandKey: 'oppo',
    aliases: ['oppo'],
    brandLabel: 'OPPO',
    tacHint: '86...',
    serialLengthLabel: '10 a 22 caracteres alfanuméricos originais',
    serialPlaceholder: 'Formato OPPO (12-16 car.): OP84XXXXXXXXXX',
    minLen: 10,
    maxLen: 22,
    lookupInstructions:
      'Marque *#06# ou abra Definições → Sobre o dispositivo → Estado.',
  }),
  androidBrandSpec({
    brandKey: 'realme',
    aliases: ['realme'],
    brandLabel: 'Realme',
    tacHint: '86...',
    serialLengthLabel: '10 a 22 caracteres alfanuméricos originais',
    serialPlaceholder: 'Formato Realme (12-16 car.): RM91XXXXXXXXXX',
    minLen: 10,
    maxLen: 22,
    lookupInstructions:
      'Marque *#06# ou abra Definições → Acerca do dispositivo → Estado.',
  }),
  androidBrandSpec({
    brandKey: 'oneplus',
    aliases: ['oneplus'],
    brandLabel: 'OnePlus',
    tacHint: '86...',
    serialLengthLabel: '10 a 20 caracteres alfanuméricos originais',
    serialPlaceholder: 'Formato OnePlus (12-16 car.): OP73XXXXXXXXXX',
    minLen: 10,
    maxLen: 20,
    lookupInstructions:
      'Marque *#06# ou abra Definições → Acerca do dispositivo → Estado.',
  }),
  androidBrandSpec({
    brandKey: 'vivo',
    aliases: ['vivo', 'iqoo'],
    brandLabel: 'Vivo',
    tacHint: '86...',
    serialLengthLabel: '10 a 22 caracteres alfanuméricos originais',
    serialPlaceholder: 'Formato Vivo (12-16 car.): VV58XXXXXXXXXX',
    minLen: 10,
    maxLen: 22,
    lookupInstructions:
      'Marque *#06# ou abra Definições → Acerca do telefone → Estado.',
  }),
  androidBrandSpec({
    brandKey: 'nokia-hmd',
    aliases: ['nokia', 'hmd'],
    brandLabel: 'Nokia / HMD',
    tacHint: '35...',
    serialLengthLabel: '8 a 20 caracteres alfanuméricos originais',
    serialPlaceholder: 'Formato Nokia / HMD (10-16 car.): B2NXXXXXXXXXX',
    minLen: 8,
    maxLen: 20,
  }),
  androidBrandSpec({
    brandKey: 'sony',
    aliases: ['sony', 'xperia'],
    brandLabel: 'Sony Xperia',
    tacHint: '35...',
    serialLengthLabel: '7 a 18 caracteres alfanuméricos / numéricos originais Sony',
    serialPlaceholder: 'Formato Sony Xperia (7-15 car.): QV77XXXXXX',
    minLen: 7,
    maxLen: 18,
  }),
  androidBrandSpec({
    brandKey: 'nothing-cmf',
    aliases: ['nothing', 'cmf'],
    brandLabel: 'Nothing / CMF',
    tacHint: '35... / 86...',
    serialLengthLabel: '10 a 20 caracteres alfanuméricos originais',
    serialPlaceholder: 'Formato Nothing / CMF (12-16 car.): NTXXXXXXXXXXXX',
    minLen: 10,
    maxLen: 20,
  }),
  androidBrandSpec({
    brandKey: 'asus',
    aliases: ['asus', 'rog', 'zenfone'],
    brandLabel: 'ASUS',
    tacHint: '35...',
    serialLengthLabel: '10 a 18 caracteres alfanuméricos (padrão ASUS: 12-15 car.)',
    serialPlaceholder: 'Formato ASUS (12-15 car.): M5AXBXXXXXXXXXX',
    minLen: 10,
    maxLen: 18,
  }),
  androidBrandSpec({
    brandKey: 'zte-nubia',
    aliases: ['zte', 'nubia', 'redmagic'],
    brandLabel: 'ZTE / Nubia',
    tacHint: '86...',
    serialLengthLabel: '10 a 22 caracteres alfanuméricos originais',
    serialPlaceholder: 'Formato ZTE / Nubia (12-18 car.): NXXXXXXXXXXXXX',
    minLen: 10,
    maxLen: 22,
  }),
  androidBrandSpec({
    brandKey: 'tcl-alcatel',
    aliases: ['tcl', 'alcatel'],
    brandLabel: 'TCL / Alcatel',
    tacHint: '35...',
    serialLengthLabel: '8 a 20 caracteres alfanuméricos originais',
    serialPlaceholder: 'Formato TCL / Alcatel (10-16 car.): TCXXXXXXXXXX',
    minLen: 8,
    maxLen: 20,
  }),
  androidBrandSpec({
    brandKey: 'lg',
    aliases: ['lg'],
    brandLabel: 'LG',
    tacHint: '35...',
    serialLengthLabel: '10 a 16 caracteres originais (padrão LG: 12-13 car.)',
    serialPlaceholder: 'Formato LG (12-13 car.): 012KPXXXXXXXX',
    minLen: 10,
    maxLen: 16,
  }),
  androidBrandSpec({
    brandKey: 'htc',
    aliases: ['htc'],
    brandLabel: 'HTC',
    tacHint: '35...',
    serialLengthLabel: '10 a 16 caracteres originais (padrão HTC: 12 car.)',
    serialPlaceholder: 'Formato HTC (12 car.): HT84XXXXXXXX',
    minLen: 10,
    maxLen: 16,
  }),
  androidBrandSpec({
    brandKey: 'lenovo',
    aliases: ['lenovo'],
    brandLabel: 'Lenovo',
    tacHint: '86... / 35...',
    serialLengthLabel: '8 a 20 caracteres alfanuméricos originais',
    serialPlaceholder: 'Formato Lenovo (8-16 car.): 8SXXXXXXXXXX',
    minLen: 8,
    maxLen: 20,
  }),
  androidBrandSpec({
    brandKey: 'blackview',
    aliases: ['blackview'],
    brandLabel: 'Blackview',
    tacHint: '35... / 86...',
    serialLengthLabel: '8 a 24 caracteres alfanuméricos originais',
    serialPlaceholder: 'Formato Blackview (10-20 car.): BVXXXXXXXXXXXX',
    minLen: 8,
    maxLen: 24,
  }),
  androidBrandSpec({
    brandKey: 'doogee',
    aliases: ['doogee'],
    brandLabel: 'Doogee',
    tacHint: '35... / 86...',
    serialLengthLabel: '8 a 24 caracteres alfanuméricos originais',
    serialPlaceholder: 'Formato Doogee (10-20 car.): DGXXXXXXXXXXXX',
    minLen: 8,
    maxLen: 24,
  }),
  androidBrandSpec({
    brandKey: 'ulefone',
    aliases: ['ulefone'],
    brandLabel: 'Ulefone',
    tacHint: '35... / 86...',
    serialLengthLabel: '8 a 24 caracteres alfanuméricos originais',
    serialPlaceholder: 'Formato Ulefone (10-20 car.): UFXXXXXXXXXXXX',
    minLen: 8,
    maxLen: 24,
  }),
  androidBrandSpec({
    brandKey: 'oukitel-cat',
    aliases: ['oukitel', 'cat'],
    brandLabel: 'Oukitel / CAT',
    tacHint: '35... / 86...',
    serialLengthLabel: '8 a 24 caracteres alfanuméricos originais',
    serialPlaceholder: 'Formato Oukitel / CAT (10-20 car.): OKXXXXXXXXXXXX',
    minLen: 8,
    maxLen: 24,
  }),
  androidBrandSpec({
    brandKey: 'meizu',
    aliases: ['meizu'],
    brandLabel: 'Meizu',
    tacHint: '86...',
    serialLengthLabel: '10 a 18 caracteres alfanuméricos originais',
    serialPlaceholder: 'Formato Meizu (12-16 car.): 81QXXXXXXXXX',
    minLen: 10,
    maxLen: 18,
  }),
  androidBrandSpec({
    brandKey: 'blackberry',
    aliases: ['blackberry'],
    brandLabel: 'BlackBerry',
    tacHint: '35...',
    serialLengthLabel: '8 a 18 caracteres originais (S/N ou PIN/PRD)',
    serialPlaceholder: 'Formato BlackBerry (8-16 car.): PRD63XXXXXXXX',
    minLen: 8,
    maxLen: 18,
  }),
  androidBrandSpec({
    brandKey: 'fairphone',
    aliases: ['fairphone'],
    brandLabel: 'Fairphone',
    tacHint: '35...',
    serialLengthLabel: '8 a 18 caracteres alfanuméricos originais',
    serialPlaceholder: 'Formato Fairphone (10-16 car.): FP4XXXXXXXXX',
    minLen: 8,
    maxLen: 18,
  }),
];

export function getHardwareIdentifierSpec(
  platform: DevicePlatform,
  brand: string,
): HardwareIdentifierSpec {
  const normalizedBrand = brand.trim().toLowerCase();
  if (platform === DevicePlatform.IOS || normalizedBrand === 'apple') {
    return BRAND_SPEC_LIST[0];
  }

  const tokens = normalizedBrand.split(/[\s/,_-]+/).filter(Boolean);
  const matched = BRAND_SPEC_LIST.find(
    (entry) =>
      entry.brandKey === normalizedBrand ||
      entry.aliases.some((alias) => tokens.includes(alias)),
  );
  if (matched) {
    return { ...matched, platform };
  }

  return {
    platform,
    brandKey: normalizedBrand || 'generic',
    brandLabel: brand.trim() || 'Fabricante Android',
    imeiPrefixHint: 'IMEI GSMA original de 15 dígitos reais (*#06#)',
    imeiPlaceholder: 'Formato 15 dígitos: 35XXXXXXXXXXXXX (*#06#)',
    serialLengthLabel: '7 a 32 caracteres alfanuméricos reais com dígitos',
    serialPlaceholder: 'Formato fábrica (7-32 car.): Ex. SN3948102948',
    serialRegex: /^(?=.*\d)[A-Z0-9]{7,32}$/,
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

  const strippedLabel = rawImei
    .trim()
    .replace(/^IMEI\s*[12]?\s*[:=#-]?\s*/i, '');
  const compact = strippedLabel.replace(/[\s-]/g, '').trim();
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

  if (
    /^(\d)\1{14}$/.test(compact) ||
    KNOWN_DUMMY_IMEIS.has(compact) ||
    compact.startsWith('00')
  ) {
    return {
      isEmpty: false,
      valid: false,
      normalized: null,
      digitCount: 15,
      tac: null,
      error:
        'IMEI fictício ou inválido. Introduza um IMEI real emitido por fabricante (TAC GSMA válido).',
    };
  }

  if (!passesImeiLuhn(compact)) {
    return {
      isEmpty: false,
      valid: false,
      normalized: null,
      digitCount: 15,
      tac: compact.slice(0, 8),
      error:
        'Dígito de controlo (Luhn) inválido. Verifique se copiou todos os 15 dígitos correctos do telemóvel.',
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

  const trimmedUpper = rawSerial
    .trim()
    .toUpperCase()
    .replace(/^(?:S\/N|S\.N|N\/S|SN|SERIAL(?:\s*NUMBER)?|SERIE)\s*[:=#-]?\s*/i, '');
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
    !/^[A-Z0-9/._-]{7,40}$/.test(normalized) ||
    /^[/._-]|[/._-]$/.test(normalized) ||
    /[/._-]{2}/.test(normalized)
  ) {
    return {
      isEmpty: false,
      valid: false,
      normalized: null,
      matchesBrandPattern: false,
      error:
        'S/N inválido. Um número de série original de telemóvel tem entre 7 e 40 caracteres alfanuméricos reais (ex.: 12345/AB67890123 ou R58XXXXXXXX).',
      brandNote: null,
    };
  }

  const alnumOnly = normalized.replace(/[-_/.]/g, '');
  const hasRealContent = /\d/.test(alnumOnly) || /^[0-9A-F]{8,24}$/.test(alnumOnly);
  if (
    alnumOnly.length < 7 ||
    !hasRealContent ||
    /^([A-Z0-9])\1+$/.test(alnumOnly) ||
    KNOWN_DUMMY_SERIALS.has(alnumOnly)
  ) {
    return {
      isEmpty: false,
      valid: false,
      normalized: null,
      matchesBrandPattern: false,
      error:
        'S/N fictício ou incompleto. Deve conter dígitos/hex reais do fabricante (mínimo 7 caracteres, sem sequências repetidas).',
      brandNote: null,
    };
  }

  const spec = getHardwareIdentifierSpec(platform, brand);
  const matchesBrandPattern =
    spec.serialRegex.test(alnumOnly) || /^[0-9A-F]{8,24}$/.test(alnumOnly);
  const brandNote = matchesBrandPattern
    ? `S/N reconhecido para ${spec.brandLabel} (${alnumOnly.length} car.)`
    : `S/N válido (${alnumOnly.length} car.) · Padrão típico ${spec.brandLabel}: ${spec.serialLengthLabel}`;

  return {
    isEmpty: false,
    valid: true,
    normalized,
    matchesBrandPattern,
    error: null,
    brandNote,
  };
}
