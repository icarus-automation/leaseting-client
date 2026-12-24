import type { KitActionProposal, KitBillProposal } from './kit-chat.types';

export const PROPOSAL_ID = '6f0d3a52-1a8e-4c1e-9b7a-3d2f1c0e9a11';
export const BILL_ID = '0b1c2d3e-4f50-4a61-8b72-93a4b5c6d7e8';

const BILL: KitBillProposal = {
  kind: 'LEASE',
  leaseId: '1c9e7b2a-5d4f-4e3a-8b1c-0a9f8e7d6c5b',
  ownershipId: null,
  chargeItemId: null,
  type: 'RENT',
  label: 'Rent',
  amount: '18000.00',
  dueDate: '2027-01-05',
  notes: null,
  tenant: { id: '3a2b1c0d-9e8f-4a7b-b6c5-d4e3f2a1b0c9', name: 'Maria Santos' },
  unit: { id: '7e6d5c4b-3a29-4180-9f7e-6d5c4b3a2918', unitNo: '4B' },
  property: { id: '9f8e7d6c-5b4a-4392-8170-6f5e4d3c2b1a', name: 'Mabini Residences' },
};

/** A proposal as the API sends it, waiting for an answer unless told otherwise. */
export function pendingProposal(
  overrides: Partial<Omit<KitActionProposal, 'bill'>> & { bill?: Partial<KitBillProposal> } = {},
): KitActionProposal {
  return {
    id: PROPOSAL_ID,
    type: 'CREATE_BILL',
    status: 'PENDING',
    billId: null,
    createdAt: '2026-12-24T07:15:58.943Z',
    confirmedAt: null,
    cancelledAt: null,
    ...overrides,
    bill: { ...BILL, ...overrides.bill },
  };
}

export function confirmedProposal(overrides: Parameters<typeof pendingProposal>[0] = {}): KitActionProposal {
  return pendingProposal({
    status: 'CONFIRMED',
    billId: BILL_ID,
    confirmedAt: '2026-12-24T07:16:20.512Z',
    ...overrides,
  });
}

export function cancelledProposal(overrides: Parameters<typeof pendingProposal>[0] = {}): KitActionProposal {
  return pendingProposal({ status: 'CANCELLED', cancelledAt: '2026-12-24T07:16:31.004Z', ...overrides });
}
