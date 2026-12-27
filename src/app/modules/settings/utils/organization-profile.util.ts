import type { OrganizationProfile, OrganizationProfileDraft } from '../../../core/models/organization.types';

interface OrganizationProfileDto {
  id?: unknown;
  name?: unknown;
  addressLine?: unknown;
  city?: unknown;
  contactEmail?: unknown;
  contactPhone?: unknown;
  officeHours?: unknown;
}

function asDto(value: unknown): OrganizationProfileDto | null {
  if (typeof value !== 'object' || value === null) return null;
  return value as OrganizationProfileDto;
}

export function parseOrganizationProfile(value: unknown): OrganizationProfile {
  const dto = asDto(value);
  if (typeof dto?.name !== 'string') {
    throw new Error('Organization name is required.');
  }

  return {
    id: typeof dto.id === 'string' ? dto.id : '',
    name: dto.name,
    addressLine: typeof dto.addressLine === 'string' ? dto.addressLine : '',
    city: typeof dto.city === 'string' ? dto.city : '',
    contactEmail: typeof dto.contactEmail === 'string' ? dto.contactEmail : '',
    // Left out, not blank, when an older API does not return them: it refuses them on save.
    ...(dto.contactPhone !== undefined && {
      contactPhone: typeof dto.contactPhone === 'string' ? dto.contactPhone : '',
    }),
    ...(dto.officeHours !== undefined && {
      officeHours: typeof dto.officeHours === 'string' ? dto.officeHours : '',
    }),
  };
}

export function toOrganizationProfilePatchBody(draft: OrganizationProfileDraft): {
  name: string;
  addressLine: string | null;
  city: string | null;
  contactEmail: string;
  contactPhone?: string | null;
  officeHours?: string | null;
} {
  const name = draft.name.trim();
  const addressLine = draft.addressLine.trim();
  const city = draft.city.trim();
  return {
    name,
    addressLine: addressLine || null,
    city: city || null,
    // The API stores a blank one as null.
    contactEmail: draft.contactEmail.trim(),
    ...(draft.contactPhone !== undefined && { contactPhone: draft.contactPhone.trim() || null }),
    ...(draft.officeHours !== undefined && { officeHours: draft.officeHours.trim() || null }),
  };
}
