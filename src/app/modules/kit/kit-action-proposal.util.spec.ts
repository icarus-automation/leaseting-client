import { cancelledProposal, confirmedProposal, pendingProposal } from './kit-action-proposal.fixture';
import { readActionProposals } from './kit-action-proposal.util';

describe('readActionProposals', () => {
  it('reads proposals exactly as the API sends them, in order', () => {
    const sent = [
      pendingProposal({ bill: { notes: 'For January' } }),
      confirmedProposal({ id: 'p-2', bill: { kind: 'DEPOSIT', label: 'Security Deposit', type: 'OTHER', chargeItemId: 'c-1' } }),
      cancelledProposal({ id: 'p-3', bill: { kind: 'OWNERSHIP', leaseId: null, ownershipId: 'o-1' } }),
    ];
    expect(readActionProposals(JSON.parse(JSON.stringify(sent)))).toEqual(sent);
  });

  it('reads a reply from an API that predates proposals as having none', () => {
    expect(readActionProposals(undefined)).toEqual([]);
    expect(readActionProposals(null)).toEqual([]);
    expect(readActionProposals({})).toEqual([]);
  });

  it.each([
    ['an action this app does not know', { ...pendingProposal(), type: 'SEND_NOTICE' }],
    ['a status it does not know', { ...pendingProposal(), status: 'EXPIRED' }],
    ['an id that is not one path segment', { ...pendingProposal(), id: '../bills' }],
    ['no bill', { ...pendingProposal(), bill: undefined }],
    ['no tenant', { ...pendingProposal(), bill: { ...pendingProposal().bill, tenant: null } }],
    ['an unreadable amount', pendingProposal({ bill: { amount: 'a lot' } })],
    ['an unreadable due date', pendingProposal({ bill: { dueDate: 'next Friday' } })],
  ])('leaves out a proposal with %s and keeps the rest', (_what, unreadable) => {
    const readable = pendingProposal({ id: 'p-9' });
    expect(readActionProposals([unreadable, null, readable])).toEqual([readable]);
  });
});
