import {
  parseOrganizationProfile,
  toOrganizationProfilePatchBody,
} from './organization-profile.util';

describe('parseOrganizationProfile', () => {
  it('turns null and missing optional fields into empty strings', () => {
    expect(
      parseOrganizationProfile({
        id: 'org-1',
        name: 'Acme Rentals',
        addressLine: null,
        city: null,
        contactEmail: null,
      }),
    ).toEqual({
      id: 'org-1',
      name: 'Acme Rentals',
      addressLine: '',
      city: '',
      contactEmail: '',
    });

    expect(parseOrganizationProfile({ id: 'org-1', name: 'Acme Rentals' })).toEqual({
      id: 'org-1',
      name: 'Acme Rentals',
      addressLine: '',
      city: '',
      contactEmail: '',
    });
  });

  it('uses an empty id when the wire omits it', () => {
    expect(parseOrganizationProfile({ name: 'Acme Rentals' })).toEqual({
      id: '',
      name: 'Acme Rentals',
      addressLine: '',
      city: '',
      contactEmail: '',
    });
  });

  it('ignores extra wire keys', () => {
    expect(
      parseOrganizationProfile({
        id: 'org-1',
        name: 'Acme Rentals',
        addressLine: '12 Osmeña Blvd',
        city: 'Cebu City',
        contactEmail: 'office@acme.test',
        slug: 'acme',
        logoUrl: 'https://cdn.example/logo.png',
      }),
    ).toEqual({
      id: 'org-1',
      name: 'Acme Rentals',
      addressLine: '12 Osmeña Blvd',
      city: 'Cebu City',
      contactEmail: 'office@acme.test',
    });
  });

  it('rejects a payload whose name is not a string', () => {
    expect(() => parseOrganizationProfile({})).toThrow('Organization name is required.');
    expect(() => parseOrganizationProfile({ name: 12 })).toThrow('Organization name is required.');
    expect(() => parseOrganizationProfile(null)).toThrow('Organization name is required.');
  });
});

describe('toOrganizationProfilePatchBody', () => {
  it('trims every field and never nulls name', () => {
    expect(
      toOrganizationProfilePatchBody({
        name: '  Acme Rentals  ',
        addressLine: '  12 Osmeña Blvd  ',
        city: '  Cebu City  ',
        contactEmail: '  office@acme.test  ',
      }),
    ).toEqual({
      name: 'Acme Rentals',
      addressLine: '12 Osmeña Blvd',
      city: 'Cebu City',
      contactEmail: 'office@acme.test',
    });

    expect(
      toOrganizationProfilePatchBody({
        name: '   ',
        addressLine: '12 Osmeña Blvd',
        city: 'Cebu City',
        contactEmail: '',
      }),
    ).toEqual({
      name: '',
      addressLine: '12 Osmeña Blvd',
      city: 'Cebu City',
      contactEmail: '',
    });
  });

  it('sends blank address fields as null, and a blank contact email as an empty string', () => {
    expect(
      toOrganizationProfilePatchBody({
        name: 'Acme Rentals',
        addressLine: '',
        city: '   ',
        contactEmail: '   ',
      }),
    ).toEqual({
      name: 'Acme Rentals',
      addressLine: null,
      city: null,
      contactEmail: '',
    });
  });
});

describe('contact details shown to tenants', () => {
  const wire = { id: 'org-1', name: 'Acme Rentals', addressLine: null, city: null, contactEmail: null };
  const draft = { name: 'Acme Rentals', addressLine: '', city: '', contactEmail: '' };

  it('reads them when the API has them, blank or not', () => {
    expect(parseOrganizationProfile({ ...wire, contactPhone: null, officeHours: 'Mon to Sat' })).toMatchObject({
      contactPhone: '',
      officeHours: 'Mon to Sat',
    });
  });

  it('leaves them out for an older API, and never sends them to it', () => {
    expect(parseOrganizationProfile(wire)).not.toHaveProperty('contactPhone');
    expect(toOrganizationProfilePatchBody(draft)).not.toHaveProperty('contactPhone');
    expect(toOrganizationProfilePatchBody(draft)).not.toHaveProperty('officeHours');
  });

  it('trims them, and sends a blank one as null', () => {
    expect(
      toOrganizationProfilePatchBody({ ...draft, contactPhone: ' (02) 8123 4567 ', officeHours: '  ' }),
    ).toMatchObject({ contactPhone: '(02) 8123 4567', officeHours: null });
  });
});

describe('parse ∘ serialize', () => {
  it('round-trips a clean draft', () => {
    const draft = {
      name: 'Acme Rentals',
      addressLine: '12 Osmeña Blvd',
      city: 'Cebu City',
      contactEmail: 'office@acme.test',
    };

    expect(parseOrganizationProfile(toOrganizationProfilePatchBody(draft))).toEqual({
      id: '',
      ...draft,
    });
  });
});
