import type { PropertyContactFields, PropertyResponse } from '../../../core/models/property.types';

const CONTACT_KEYS = ['contactName', 'contactPhone', 'contactEmail', 'officeHours'] as const;

export type PropertyContactFormValue = Record<(typeof CONTACT_KEYS)[number], string>;

/** Whether the API knows property contacts. An older one leaves the fields out, and refuses them. */
export function hasPropertyContact(property: PropertyResponse): boolean {
  return property.contactName !== undefined;
}

export function propertyContactFormValue(property: PropertyResponse): PropertyContactFormValue {
  return {
    contactName: property.contactName ?? '',
    contactPhone: property.contactPhone ?? '',
    contactEmail: property.contactEmail ?? '',
    officeHours: property.officeHours ?? '',
  };
}

/**
 * What to send. An edit sends all four, blank to clear one. A new property sends only what was
 * filled in, and an edit against an older API sends none.
 */
export function propertyContactPayload(
  value: PropertyContactFormValue,
  target: PropertyResponse | null,
): PropertyContactFields {
  if (target && !hasPropertyContact(target)) return {};
  const entries = CONTACT_KEYS.map((key) => [key, value[key].trim()] as const);
  return Object.fromEntries(target ? entries : entries.filter(([, text]) => text !== ''));
}
