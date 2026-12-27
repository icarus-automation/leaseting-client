import type { AuditEvent } from '../../core/models/audit-event.types';
import {
  AUDIT_AREA_ACTIONS,
  auditActionLabel,
  auditFieldChanges,
  describeAuditEvent,
  targetName,
} from './audit-event.util';

function event(overrides: Partial<AuditEvent>): AuditEvent {
  return {
    id: 'e-1',
    action: 'MEMBER_ROLE_CHANGED',
    actor: { id: 'u-1', name: 'Olive Reyes', email: 'olive@example.com' },
    target: { type: 'MEMBER', id: 'm-1', label: 'Ana Cruz <ana@example.com>' },
    area: 'team',
    propertyId: null,
    before: null,
    after: null,
    createdAt: '2026-10-30T02:20:11.000Z',
    ...overrides,
  };
}

describe('describeAuditEvent', () => {
  it('names both roles on a role change, custom roles by name', () => {
    expect(
      describeAuditEvent(
        event({
          before: { role: 'member', roleName: 'Member' },
          after: { role: '6f1c2a9e-4b7d-4c1e-9a3f-2d8b5e7c1a40', roleName: 'Leasing agent' },
        }),
      ),
    ).toBe("Changed Ana Cruz's role from Member to Leasing agent");
  });

  it('reads an invitation by its email and role', () => {
    expect(
      describeAuditEvent(
        event({
          action: 'INVITATION_CREATED',
          target: { type: 'INVITATION', id: 'i-1', label: 'ben@example.com' },
          after: { email: 'ben@example.com', role: 'admin' },
        }),
      ),
    ).toBe('Invited ben@example.com as Admin');
  });

  it('adds the property limits an invitation carries, by name', () => {
    expect(
      describeAuditEvent(
        event({
          action: 'INVITATION_CREATED',
          target: { type: 'INVITATION', id: 'i-1', label: 'ben@example.com' },
          after: {
            email: 'ben@example.com',
            role: '6f1c2a9e-4b7d-4c1e-9a3f-2d8b5e7c1a40',
            roleName: 'Leasing agent',
            propertyIds: ['p-1'],
            propertyNames: ['Brickstone'],
          },
        }),
      ),
    ).toBe('Invited ben@example.com as Leasing agent, limited to Brickstone');
  });

  it('reads a property access change as a limit, or as every property', () => {
    const change = (after: Record<string, unknown>) =>
      describeAuditEvent(event({ action: 'MEMBER_PROPERTY_ACCESS_CHANGED', before: { propertyIds: [] }, after }));

    expect(change({ propertyIds: ['p-1', 'p-2'], propertyNames: ['Brickstone', 'Harbor View'] })).toBe(
      'Limited Ana Cruz to Brickstone, Harbor View',
    );
    expect(change({ propertyIds: ['p-1', 'p-2'], propertyNames: ['Brickstone', null] })).toBe(
      'Limited Ana Cruz to 2 properties',
    );
    expect(change({ propertyIds: [], propertyNames: [] })).toBe('Gave Ana Cruz access to every property');
    expect(auditActionLabel('MEMBER_PROPERTY_ACCESS_CHANGED')).toBe('Property access changed');
  });

  it('reads card links and the permission to make them', () => {
    const target = { type: 'PARKING_PASS' as const, id: 'p-1', label: 'ABC 123' };
    const linked = (before: string | null) =>
      describeAuditEvent(
        event({ action: 'PARKING_PASS_CARD_LINKED', area: 'parking', target, before: { cardUid: before }, after: { cardUid: '490FA779' } }),
      );

    expect(linked(null)).toBe('Linked card 490FA779 to ABC 123');
    expect(linked('DEADBEEF')).toBe('Replaced card DEADBEEF with 490FA779 on ABC 123');
    expect(
      describeAuditEvent(
        event({ action: 'PARKING_PASS_CARD_UNLINKED', area: 'parking', target, before: { cardUid: '490FA779' }, after: { cardUid: null } }),
      ),
    ).toBe('Unlinked card 490FA779 from ABC 123');

    const permissions = (codes: string[]) =>
      describeAuditEvent(event({ action: 'MEMBER_PERMISSIONS_CHANGED', before: {}, after: { permissions: codes } }));
    expect(permissions(['parking_passes:administer'])).toBe('Let Ana Cruz link pass cards');
    expect(permissions([])).toBe('Stopped Ana Cruz from linking pass cards');
  });

  it('writes accepted invitations from the joiner’s side', () => {
    expect(describeAuditEvent(event({ action: 'INVITATION_ACCEPTED', after: { role: 'member' } }))).toBe(
      'Joined as Member',
    );
  });

  it('lists the fields a role edit touched', () => {
    expect(
      describeAuditEvent(
        event({
          action: 'ROLE_UPDATED',
          target: { type: 'ROLE', id: 'r-1', label: 'Leasing agent' },
          before: { permissions: [] },
          after: { name: 'Leasing agent', permissions: ['leases:view'] },
        }),
      ),
    ).toBe('Edited the role Leasing agent: name, permissions');
  });

  it('reads a published privacy notice by its version', () => {
    expect(
      describeAuditEvent(
        event({
          action: 'PRIVACY_NOTICE_PUBLISHED',
          area: 'settings',
          target: { type: 'PRIVACY_NOTICE', id: 'n-2', label: 'Privacy notice v2' },
          before: { version: 1 },
          after: { version: 2 },
        }),
      ),
    ).toBe('Published privacy notice v2');
  });

  it('tells a staff attestation from a tenant agreeing in Residence Care', () => {
    const consent = (source: string) =>
      event({
        action: 'PRIVACY_CONSENT_RECORDED',
        area: 'tenants',
        target: { type: 'PRIVACY_CONSENT', id: 'c-1', label: 'Maria Santos' },
        after: { noticeVersion: 2, source },
      });

    expect(describeAuditEvent(consent('Signed consent form'))).toBe(
      "Recorded Maria Santos's signed consent to privacy notice v2",
    );
    expect(describeAuditEvent(consent('Residence Care'))).toBe('Maria Santos agreed to privacy notice v2 in Residence Care');
  });

  it('reads a restored tenant', () => {
    expect(
      describeAuditEvent(
        event({ action: 'RESIDENT_RESTORED', target: { type: 'RESIDENT', id: 'r-1', label: 'Lauren Tan' } }),
      ),
    ).toBe('Restored Lauren Tan');
  });

  it('reads a tenant deleting their app account, and staff giving them a new login', () => {
    const rafael = { type: 'RESIDENT', id: 'r-7', label: 'Rafael Domingo' } as const;
    const deleted = event({
      action: 'RESIDENT_APP_ACCOUNT_DELETED',
      area: 'tenants',
      actor: { id: 'u-7', name: 'Rafael Domingo', email: 'rafael.domingo@gmail.com' },
      target: rafael,
      before: { status: 'Active' },
      after: { status: 'Deleted by tenant' },
    });
    const reEnabled = event({
      action: 'RESIDENT_ACCESS_CHANGED',
      area: 'tenants',
      target: rafael,
      before: { status: 'Deleted by tenant' },
      after: { status: 'Must change password' },
    });

    expect(auditActionLabel('RESIDENT_APP_ACCOUNT_DELETED')).toBe('App account deleted');
    expect(describeAuditEvent(deleted)).toBe('Rafael Domingo deleted their Residence Care account');
    expect(auditFieldChanges(deleted.before, deleted.after)).toEqual([
      { key: 'status', label: 'Status', kind: 'changed', before: 'Active', after: 'Deleted by tenant' },
    ]);
    expect(describeAuditEvent(reEnabled)).toBe('Residence Care access changed: Rafael Domingo');
    expect(auditFieldChanges(reEnabled.before, reEnabled.after)).toEqual([
      { key: 'status', label: 'Status', kind: 'changed', before: 'Deleted by tenant', after: 'Must change password' },
    ]);
    expect(AUDIT_AREA_ACTIONS.tenants).toContain('RESIDENT_APP_ACCOUNT_DELETED');
  });

  it('files privacy events under tenants and settings', () => {
    expect(AUDIT_AREA_ACTIONS.tenants).toEqual(expect.arrayContaining(['RESIDENT_RESTORED', 'PRIVACY_CONSENT_RECORDED']));
    expect(AUDIT_AREA_ACTIONS.settings).toContain('PRIVACY_NOTICE_PUBLISHED');
  });

  it('reads each step of a work order, with the reason or note it came with', () => {
    const target = { type: 'MAINTENANCE_REQUEST' as const, id: 'req-1', label: 'Leaking faucet' };
    const step = (action: string, after: Record<string, unknown>) =>
      describeAuditEvent(event({ action, area: 'maintenance', target, after }));

    expect(step('MAINTENANCE_REQUEST_STARTED', { status: 'In progress' })).toBe('Started the work order Leaking faucet');
    expect(step('MAINTENANCE_REQUEST_RESOLVED', { status: 'Resolved' })).toBe('Resolved the work order Leaking faucet');
    expect(step('MAINTENANCE_REQUEST_CANCELLED', { status: 'Cancelled', cancelReason: 'Duplicate.' })).toBe(
      'Cancelled the work order Leaking faucet. Duplicate.',
    );
    expect(step('MAINTENANCE_REQUEST_CANCELLED', { status: 'Cancelled' })).toBe('Cancelled the work order Leaking faucet');
    expect(step('MAINTENANCE_REQUEST_REOPENED', { status: 'Open', reopenNote: 'Still dripping.' })).toBe(
      'Reopened the work order Leaking faucet. Still dripping.',
    );
    expect(AUDIT_AREA_ACTIONS.maintenance).toHaveLength(4);
    expect(AUDIT_AREA_ACTIONS.announcements).toHaveLength(4);
    expect(auditFieldChanges({ status: 'In progress' }, { status: 'Resolved', resolveNote: 'New washer.', photos: 2 })).toEqual([
      { key: 'status', label: 'Status', kind: 'changed', before: 'In progress', after: 'Resolved' },
      { key: 'resolveNote', label: 'Note to tenant', kind: 'added', value: 'New washer.' },
      { key: 'photos', label: 'Photos', kind: 'added', value: '2' },
    ]);
  });

  it('reads each step of a building notice, with who it went to', () => {
    const target = { type: 'ANNOUNCEMENT' as const, id: 'notice-1', label: 'Water interruption' };
    const step = (action: string, after: Record<string, unknown> | null) =>
      describeAuditEvent(event({ action, area: 'announcements', target, after }));

    expect(step('ANNOUNCEMENT_CREATED', { shownTo: 'Brickstone' })).toBe('Drafted the notice Water interruption');
    expect(step('ANNOUNCEMENT_EDITED', { title: 'Water interruption' })).toBe('Edited the notice Water interruption');
    expect(step('ANNOUNCEMENT_PUBLISHED', { shownTo: 'Every property' })).toBe(
      'Published the notice Water interruption to Every property',
    );
    expect(step('ANNOUNCEMENT_REMOVED', null)).toBe('Removed the notice Water interruption');
    expect(auditFieldChanges({ body: 'Noon.' }, { body: '1 PM.' })).toEqual([
      { key: 'body', label: 'Message', kind: 'changed', before: 'Noon.', after: '1 PM.' },
    ]);
  });

  it('reads a cancelled bill with its due date and reason', () => {
    const cancelled = event({
      action: 'BILL_CANCELLED',
      area: 'bills',
      target: { type: 'BILL', id: 'bill-1', label: 'Rent · Ana Cruz · 4A' },
      before: { status: 'Unpaid' },
      after: { status: 'Cancelled', dueDate: '2026-09-01', reason: 'Billed twice', cancelledBy: 'Parking pass billing' },
    });

    expect(auditActionLabel('BILL_CANCELLED')).toBe('Bill cancelled');
    expect(describeAuditEvent(cancelled)).toBe('Cancelled Rent · Ana Cruz · 4A, due Sep 1, 2026. Billed twice');
    expect(describeAuditEvent({ ...cancelled, after: null })).toBe('Cancelled Rent · Ana Cruz · 4A');
    expect(auditFieldChanges(cancelled.before, cancelled.after)).toEqual([
      { key: 'status', label: 'Status', kind: 'changed', before: 'Unpaid', after: 'Cancelled' },
      { key: 'dueDate', label: 'Due date', kind: 'added', value: '2026-09-01' },
      { key: 'reason', label: 'Reason', kind: 'added', value: 'Billed twice' },
      { key: 'cancelledBy', label: 'Cancelled by', kind: 'added', value: 'Parking pass billing' },
    ]);
    // Bills deleted before cancelling replaced it stay filterable.
    expect(AUDIT_AREA_ACTIONS.bills).toEqual(['BILL_CREATED', 'BILL_EDITED', 'BILL_CANCELLED', 'BILL_DELETED']);
  });

  it('still reads a bill deleted before cancelling replaced it', () => {
    const deleted = event({ action: 'BILL_DELETED', target: { type: 'BILL', id: 'bill-1', label: 'Rent · 4A' } });

    expect(auditActionLabel('BILL_DELETED')).toBe('Bill deleted');
    expect(describeAuditEvent(deleted)).toBe('Bill deleted: Rent · 4A');
  });

  it('reads deposit refunds and applications, and late-fee switches on a lease', () => {
    const target = { type: 'LEASE' as const, id: 'lease-1', label: 'Ana Cruz · 101' };
    const read = (action: string, after: Record<string, unknown>) =>
      describeAuditEvent(event({ action, area: action === 'LEASE_LATE_FEES_CHANGED' ? 'leases' : 'payments', target, after }));

    expect(read('DEPOSIT_REFUNDED', { amount: '2000.00', heldBalance: '3000.00' })).toBe(
      "Refunded ₱2,000.00 of Ana Cruz · 101's deposit",
    );
    expect(read('DEPOSIT_APPLIED', { amount: '3000.00', bill: 'Repairs' })).toBe(
      "Applied ₱3,000.00 of Ana Cruz · 101's deposit to Repairs",
    );
    expect(read('LEASE_LATE_FEES_CHANGED', { automaticLateFees: 'On', legalConfirmed: 'Yes' })).toBe(
      'Turned on automatic late fees for Ana Cruz · 101',
    );
    expect(read('LEASE_LATE_FEES_CHANGED', { automaticLateFees: 'Off' })).toBe('Turned off automatic late fees for Ana Cruz · 101');
    expect(AUDIT_AREA_ACTIONS.payments).toEqual(expect.arrayContaining(['DEPOSIT_REFUNDED', 'DEPOSIT_APPLIED']));
    expect(AUDIT_AREA_ACTIONS.leases).toContain('LEASE_LATE_FEES_CHANGED');
    expect(auditFieldChanges(null, { heldBalance: '3000.00', legalConfirmed: 'Yes' })).toEqual([
      { key: 'heldBalance', label: 'Held after', kind: 'added', value: '3000.00' },
      { key: 'legalConfirmed', label: 'Legal confirmation', kind: 'added', value: 'Yes' },
    ]);
  });

  it('falls back to a readable label for an action this client does not know', () => {
    expect(describeAuditEvent(event({ action: 'MEMBER_PROPERTIES_LIMITED' }))).toBe(
      'Member properties limited: Ana Cruz',
    );
  });
});

describe('audit labels', () => {
  it('strips the email from a member label', () => {
    expect(targetName('Ana Cruz <ana@example.com>')).toBe('Ana Cruz');
    expect(targetName('ben@example.com')).toBe('ben@example.com');
    expect(targetName(null)).toBe('someone');
  });

  it('labels known actions and humanizes unknown ones', () => {
    expect(auditActionLabel('OWNERSHIP_TRANSFERRED')).toBe('Ownership transferred');
    expect(auditActionLabel('SOMETHING_NEW')).toBe('Something new');
  });
});
