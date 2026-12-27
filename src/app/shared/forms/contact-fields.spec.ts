import { CONTACT_PHONE_PATTERN } from './contact-fields';

describe('CONTACT_PHONE_PATTERN', () => {
  it('accepts mobiles and office landlines', () => {
    for (const phone of ['+63 917 123 4567', '0917-123-4567', '(02) 8123 4567', ' 8123 4567 ']) {
      expect(CONTACT_PHONE_PATTERN.test(phone), phone).toBe(true);
    }
  });

  it('refuses words and numbers that are too short or too long', () => {
    for (const phone of ['call the desk', '12345', '1234567890123456', '8123 4567 loc 2']) {
      expect(CONTACT_PHONE_PATTERN.test(phone), phone).toBe(false);
    }
  });
});
