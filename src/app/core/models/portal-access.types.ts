export type PortalAccessStatus = 'INACTIVE' | 'INVITED' | 'ACTIVE' | 'DISABLED';

export interface PortalAccessResponse {
  residentId: string;
  status: PortalAccessStatus;
  email: string | null;
  /**
   * When the tenant deleted their Residence Care account themselves. Set only
   * while they have no login (`INACTIVE`); setting up a new login clears it.
   */
  appAccountDeletedAt: string | null;
}
