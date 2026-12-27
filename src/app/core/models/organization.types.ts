export interface OrganizationProfile {
  id: string;
  name: string;
  addressLine: string;
  city: string;
  /** Where tenants' replies to Leaseting emails go. Blank when there is none. */
  contactEmail: string;
  /** Shown to tenants in Residence Care. Missing when an older API does not have it. */
  contactPhone?: string;
  /** When the office is open, shown with the phone. Missing when an older API does not have it. */
  officeHours?: string;
}

export type OrganizationProfileDraft = Omit<OrganizationProfile, 'id'>;

export const ORGANIZATION_PROFILE_LIMITS = {
  name: { min: 2, max: 120 },
  addressLine: { max: 200 },
  city: { max: 80 },
  contactEmail: { max: 254 },
} as const;
