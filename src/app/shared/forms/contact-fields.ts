/** Limits and format of the contact details tenants see in Residence Care. The API enforces the same. */

export const CONTACT_LIMITS = { name: 120, phone: 30, email: 254, officeHours: 120 } as const;

/** A mobile or an office landline: "+63 917 123 4567", "(02) 8123 4567". */
export const CONTACT_PHONE_PATTERN = /^\s*(?=(?:\D*\d){7,15}\D*$)\+?[0-9(][0-9 ()-]*$/;

export const CONTACT_PHONE_ERROR = 'Enter a phone number, such as (02) 8123 4567.';
