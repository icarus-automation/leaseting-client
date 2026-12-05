import { greetingName } from './greeting-name.util';

describe('greetingName', () => {
  it('greets a person by their first name', () => {
    expect(greetingName('Ace Gabriel')).toBe('Ace');
    expect(greetingName('  Maria   Santos ')).toBe('Maria');
  });

  it('keeps a role or team account whole', () => {
    expect(greetingName('Leaseting Admin')).toBe('Leaseting Admin');
    expect(greetingName('Front Desk')).toBe('Front Desk');
  });

  it('cuts a very long role name to its first word', () => {
    expect(greetingName('Brickstone Residences Property Management Team')).toBe('Brickstone');
  });

  it('greets nobody by an email address or a blank name', () => {
    expect(greetingName('admin@leaseting.com')).toBeNull();
    expect(greetingName('')).toBeNull();
    expect(greetingName(undefined)).toBeNull();
  });
});
