import { isValidPhone, normalizePhone } from './phone.util';

describe('normalizePhone', () => {
  it.each([
    ['0812 3456 7890', '081234567890'],
    ['+62 812-3456-7890', '081234567890'],
    ['62812.3456.7890', '081234567890'],
    ['(0287) 471234', '0287471234'],
    ['022-1234567', '0221234567'],
  ])('%s → %s', (raw, normalized) => {
    expect(normalizePhone(raw)).toBe(normalized);
    expect(isValidPhone(raw)).toBe(true);
  });

  it.each([
    ['471234', 'no area code'],
    ['471234,471235', 'two numbers'],
    ['RANCAEKEK', 'a place name'],
    ['0812345', 'too short'],
    ['08123456789012', 'too long'],
    ['8123456789', 'no leading 0'],
  ])('refuses %s (%s)', (raw) => {
    expect(isValidPhone(raw)).toBe(false);
  });
});
