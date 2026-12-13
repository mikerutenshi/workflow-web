// Same rule as backend/src/utils/phone.util.ts; keep the two in step.
// Indonesian numbers are stored digits-only, starting with 0.

export const PHONE_PATTERN = /^0\d{8,12}$/;

/** "+62 812-3456-7890" → "081234567890". */
export function normalizePhone(raw: string): string {
  return raw.replace(/[\s\-./()]/g, '').replace(/^\+?62(?=\d)/, '0');
}

/**
 * For reading: mobile numbers (08…) in groups of four, 0812-3456-7890.
 * Landlines are left whole, since area codes run 2 to 4 digits.
 */
export function formatPhone(phone: string | null | undefined): string {
  if (!phone) return '';
  return phone.startsWith('08')
    ? phone.replace(/^(\d{4})(\d{4})(\d+)$/, '$1-$2-$3')
    : phone;
}
