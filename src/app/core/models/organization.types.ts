export interface OrganizationProfile {
  id: string;
  name: string;
  addressLine: string;
  city: string;
  /** Where tenants' replies to Leaseting emails go. Blank when there is none. */
  contactEmail: string;
}

export type OrganizationProfileDraft = Pick<OrganizationProfile, 'name' | 'addressLine' | 'city' | 'contactEmail'>;

export const ORGANIZATION_PROFILE_LIMITS = {
  name: { min: 2, max: 120 },
  addressLine: { max: 200 },
  city: { max: 80 },
  contactEmail: { max: 254 },
} as const;
