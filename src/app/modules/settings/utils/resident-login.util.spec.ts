import { residentFullName, residentIdsWithEmail, sameEmail } from './resident-login.util';

describe('sameEmail', () => {
  it('ignores case and edge spaces', () => {
    expect(sameEmail('Ana@Example.com ', ' ana@example.com')).toBe(true);
  });

  it('never matches a missing or blank email', () => {
    expect(sameEmail(null, null)).toBe(false);
    expect(sameEmail('', '')).toBe(false);
    expect(sameEmail('ana@example.com', null)).toBe(false);
  });
});

describe('residentIdsWithEmail', () => {
  const residents = [
    { id: 't-1', email: 'ana@example.com' },
    { id: 't-2', email: 'ben@example.com' },
    { id: 't-3', email: 'ANA@example.com' },
    { id: 't-4', email: null },
    { id: 't-1', email: 'ana@example.com' },
  ];

  it('lists each tenant whose email matches the login once', () => {
    expect(residentIdsWithEmail(residents, 'ana@example.com')).toEqual(['t-1', 't-3']);
  });

  it('finds nobody for an email no tenant carries', () => {
    expect(residentIdsWithEmail(residents, 'new@example.com')).toEqual([]);
  });
});

describe('residentFullName', () => {
  it('joins first and last name', () => {
    expect(residentFullName({ firstName: 'Ana', lastName: 'Cruz' })).toBe('Ana Cruz');
  });
});
