import { BadRequestException } from '@nestjs/common';

const E164_REGEX = /^\+[1-9]\d{7,14}$/;

/**
 * Normalizes phone numbers into compact E.164 format.
 * Defaults bare 9-digit Mozambican mobile numbers (8x...) to +258 if no country code is given,
 * and otherwise requires explicit international format (+<country><number>).
 */
export function normalizePhoneNumber(rawPhone: string): string {
  const compact = rawPhone.replace(/[\s\-().]/g, '').trim();
  const normalized = compact.startsWith('00')
    ? `+${compact.slice(2)}`
    : /^8\d{8}$/.test(compact)
      ? `+258${compact}`
      : compact.startsWith('+')
        ? compact
        : `+${compact}`;

  if (!E164_REGEX.test(normalized)) {
    throw new BadRequestException(
      'Invalid phone number format. Use international E.164 format (e.g. +258841234567).',
    );
  }

  return normalized;
}
