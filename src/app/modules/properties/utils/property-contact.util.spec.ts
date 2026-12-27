import type { PropertyResponse } from '../../../core/models/property.types';
import { propertyContactFormValue, propertyContactPayload } from './property-contact.util';

const BLANK = { contactName: '', contactPhone: '', contactEmail: '', officeHours: '' };
const SAVED = {
  contactName: 'Front desk',
  contactPhone: '(02) 8123 4567',
  contactEmail: null,
  officeHours: null,
} as PropertyResponse;

describe('property contact', () => {
  it('fills the form from the saved contact', () => {
    expect(propertyContactFormValue(SAVED)).toEqual({ ...BLANK, contactName: 'Front desk', contactPhone: '(02) 8123 4567' });
    expect(propertyContactFormValue({} as PropertyResponse)).toEqual(BLANK);
  });

  it('sends every field on an edit, so a blank one clears it', () => {
    expect(propertyContactPayload({ ...BLANK, contactName: ' Front desk ' }, SAVED)).toEqual({
      ...BLANK,
      contactName: 'Front desk',
    });
  });

  it('sends only what was filled in on a new property', () => {
    expect(propertyContactPayload({ ...BLANK, officeHours: 'Mon to Sat ' }, null)).toEqual({ officeHours: 'Mon to Sat' });
    expect(propertyContactPayload({ ...BLANK, contactEmail: '  ' }, null)).toEqual({});
  });

  it('sends nothing to an older API that does not return the fields', () => {
    expect(propertyContactPayload({ ...BLANK, contactName: 'Front desk' }, {} as PropertyResponse)).toEqual({});
  });
});
