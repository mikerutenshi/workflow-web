// Indonesian phone numbers, landline (0287 471234, 022 1234567) or mobile
// (0812 3456 7890), stored one way: digits only, starting with 0. The same
// rule is in frontend/app/utils/phone.ts; keep the two in step.

/** 0, then 8 to 12 more digits. */
export const PHONE_PATTERN = /^0\d{8,12}$/;

export const PHONE_MESSAGE =
  'Phone must be an Indonesian number starting with 0 or +62, 9 to 13 digits, e.g. 0812 3456 7890.';

/**
 * Drops spaces, dashes, dots, slashes and brackets and turns +62 / 62 into 0:
 * "+62 812-3456-7890" → "081234567890". Text that isn't a number comes back
 * with only that cleanup, so PHONE_PATTERN can reject it.
 */
export function normalizePhone(raw: string): string {
  return raw.replace(/[\s\-./()]/g, '').replace(/^\+?62(?=\d)/, '0');
}

export const isValidPhone = (raw: string) =>
  PHONE_PATTERN.test(normalizePhone(raw));
