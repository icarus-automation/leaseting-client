import { formatPhLocal, isValidPhone, parsePhone, phoneDisplay, phoneValue } from './phone.util';

describe('phone util', () => {
  it.each([
    ['09171234567', '917 123 4567'],
    ['0917-123-4567', '917 123 4567'],
    ['+63 917 123 4567', '917 123 4567'],
    ['639171234567', '917 123 4567'],
    ['9171234567', '917 123 4567'],
  ])('reads %s as the Philippine mobile %s', (raw, display) => {
    const draft = parsePhone(raw);
    expect(draft).toEqual({ kind: 'ph', local: '9171234567' });
    expect(phoneDisplay(draft)).toBe(display);
    expect(phoneValue(draft)).toBe('+63 917 123 4567');
  });

  it('groups landlines by area code', () => {
    expect(formatPhLocal('281234567')).toBe('2 8123 4567');
    expect(formatPhLocal('321234567')).toBe('32 123 4567');
  });

  it('keeps an international number as typed', () => {
    const draft = parsePhone('+1  415 555 0132');
    expect(draft).toEqual({ kind: 'intl', text: '+1 415 555 0132' });
    expect(phoneValue(draft)).toBe('+1 415 555 0132');
  });

  it('saves a blank number as blank', () => {
    expect(phoneValue(parsePhone(''))).toBe('');
  });

  it('accepts full mobiles, landlines and international numbers', () => {
    expect(isValidPhone('+63 917 123 4567')).toBe(true);
    expect(isValidPhone('09171234567')).toBe(true);
    expect(isValidPhone('8123 4567')).toBe(true);
    expect(isValidPhone('+44 20 7946 0958')).toBe(true);
    expect(isValidPhone('')).toBe(true);
  });

  it('refuses a short mobile, a stray number and a bare plus', () => {
    expect(isValidPhone('+63 917 123')).toBe(false);
    expect(isValidPhone('12345')).toBe(false);
    expect(isValidPhone('+')).toBe(false);
  });
});
