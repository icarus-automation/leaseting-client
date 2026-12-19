import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import { of, throwError } from 'rxjs';

import { AuthService } from '../../../../core/auth/auth.service';
import type { DepositTransaction, LeaseDeposit, ResidentDepositSummary } from '../../../../core/models/deposit.types';
import type { LeaseDetail } from '../../../../core/models/lease.types';
import { ConfirmService } from '../../../../shared/ui/confirm/confirm.service';
import { BillsService } from '../../../bills/services/bills.service';
import { DepositsService } from '../../../leases/services/deposits.service';
import { LeasesService } from '../../../leases/services/leases.service';
import { ChargeItemsService } from '../../../settings/services/charge-items.service';
import { ResidentDeposits } from './resident-deposits';
import { depositLeaseStatus, groupResidentDeposits } from './resident-deposits.util';

const summary = (overrides: Partial<ResidentDepositSummary>): ResidentDepositSummary => ({
  leaseId: 'lease-1',
  unitNo: '103',
  propertyName: 'Brickstone',
  heldBalance: '0.00',
  pendingAmount: '0.00',
  leaseStatus: 'ACTIVE',
  held: '0.00',
  applied: '0.00',
  refunded: '0.00',
  ...overrides,
});

const LEASE = {
  id: 'lease-1',
  billsElectricity: true,
  billsWater: true,
  resident: { id: 'resident-1', firstName: 'Lauren', lastName: 'Tan' },
  unit: { id: 'unit-1', unitNo: '103', property: { id: 'prop-1', name: 'Brickstone' } },
} as LeaseDetail;

const REFUND: DepositTransaction = {
  id: 'refund-1',
  type: 'REFUND',
  amount: '5000.00',
  occurredOn: '2026-12-01',
  note: 'Returned at move-out',
  referenceNo: null,
  bill: null,
  paymentId: null,
  reversedTransactionId: null,
  isReversed: false,
  createdByName: 'Staff One',
  createdAt: '2026-12-01T03:00:00.000Z',
};

const ledger = (heldBalance: string, transactions: DepositTransaction[] = []): LeaseDeposit => ({
  leaseId: 'lease-1',
  heldBalance,
  held: '5000.00',
  refunded: '0.00',
  applied: '0.00',
  pendingCharges: [],
  transactions,
});

describe('groupResidentDeposits', () => {
  it('lists current leases first, then past leases still holding money, and folds settled past ones', () => {
    const groups = groupResidentDeposits([
      summary({ leaseId: 'settled-past', leaseStatus: 'ENDED', held: '10000.00', refunded: '10000.00' }),
      summary({ leaseId: 'moved-out', leaseStatus: 'TERMINATED', heldBalance: '4000.00' }),
      summary({ leaseId: 'current', heldBalance: '18000.00' }),
      summary({ leaseId: 'owed-past', leaseStatus: 'ENDED', pendingAmount: '500.00' }),
    ]);

    expect(groups.open.map((lease) => lease.summary.leaseId)).toEqual(['current', 'moved-out', 'owed-past']);
    expect(groups.settled.map((lease) => lease.summary.leaseId)).toEqual(['settled-past']);
    expect(groups.totalHeld).toBe(22000);
    expect(groups.open.find((lease) => lease.summary.leaseId === 'moved-out')?.movedOut).toBe(true);
  });

  it('reads the status from the lease dates when an older API leaves it out', () => {
    expect(
      depositLeaseStatus(
        summary({ leaseStatus: undefined, startDate: '2024-01-01', endDate: '2024-12-31', terminatedAt: null }),
      ),
    ).toBe('ENDED');
    expect(
      depositLeaseStatus(
        summary({ leaseStatus: undefined, startDate: '2024-01-01', endDate: '2099-12-31', terminatedAt: '2025-03-01' }),
      ),
    ).toBe('TERMINATED');
  });

  it('shows no breakdown when the API sends no totals', () => {
    const [lease] = groupResidentDeposits([
      summary({ held: undefined, applied: undefined, refunded: undefined, heldBalance: '5000.00' }),
    ]).open;
    expect(lease.breakdown).toBeNull();
  });
});

describe('ResidentDeposits', () => {
  const api = { forResident: vi.fn(), forLease: vi.fn(), refund: vi.fn(), apply: vi.fn() };
  const { forResident } = api;
  let permissions: string[];
  let fixture: ComponentFixture<ResidentDeposits>;

  async function render(): Promise<HTMLElement> {
    await TestBed.configureTestingModule({
      imports: [ResidentDeposits],
      providers: [
        provideRouter([]),
        { provide: DepositsService, useValue: api },
        { provide: LeasesService, useValue: { get: vi.fn(() => of(LEASE)) } },
        { provide: BillsService, useValue: { list: vi.fn(() => of({ data: [], meta: {} })) } },
        { provide: ChargeItemsService, useValue: { list: vi.fn(() => of([])) } },
        { provide: AuthService, useValue: { canAll: (codes: string[]) => codes.every((code) => permissions.includes(code)) } },
        { provide: MessageService, useValue: { add: vi.fn() } },
        { provide: ConfirmService, useValue: { danger: vi.fn() } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(ResidentDeposits);
    fixture.componentRef.setInput('residentId', 'resident-1');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  const button = (host: HTMLElement, label: string) =>
    [...host.querySelectorAll('button')].find((candidate) => candidate.textContent?.trim() === label);

  beforeEach(() => {
    permissions = ['payments:record', 'leases:view'];
    api.forLease.mockReturnValue(of(ledger('5000.00')));
  });

  afterEach(() => {
    fixture.destroy();
    vi.resetAllMocks();
    TestBed.resetTestingModule();
  });

  it('totals what is held, breaks each lease down and notes deposits still owed', async () => {
    forResident.mockReturnValue(
      of([summary({ heldBalance: '18000.00', pendingAmount: '1000.00', held: '20000.00', applied: '2000.00' })]),
    );
    const text = (await render()).textContent ?? '';

    expect(forResident).toHaveBeenCalledWith('resident-1');
    expect(text).toContain('Deposits held');
    expect(text).toContain('₱18,000.00');
    expect(text).toContain('Received ₱20,000.00 · Applied ₱2,000.00');
    expect(text).toContain('Held now ₱18,000.00');
    expect(text).toContain('₱1,000.00 deposit still owed');
  });

  it('flags a tenant who moved out with money still held', async () => {
    forResident.mockReturnValue(
      of([summary({ leaseStatus: 'TERMINATED', heldBalance: '4500.00', held: '15000.00', applied: '10500.00' })]),
    );
    const text = (await render()).textContent ?? '';

    expect(text).toContain('Moved out · ₱4,500.00 still held');
  });

  it('keeps the card for a tenant whose deposits are all settled, with them behind Show settled', async () => {
    forResident.mockReturnValue(
      of([summary({ leaseId: 'old', leaseStatus: 'ENDED', held: '10000.00', refunded: '10000.00' })]),
    );
    const element = await render();

    expect(element.textContent).toContain('Nothing held now');
    expect(element.textContent).not.toContain('Refunded ₱10,000.00');

    const toggle = [...element.querySelectorAll('button')].find((button) => button.textContent?.includes('Show settled'));
    expect(toggle?.textContent).toContain('Show settled (1)');
    expect(toggle?.getAttribute('aria-expanded')).toBe('false');
    toggle!.click();
    fixture.detectChanges();

    expect(element.textContent).toContain('Refunded ₱10,000.00');
    expect(element.textContent).toContain('Settled');
    expect(toggle?.getAttribute('aria-expanded')).toBe('true');
  });

  it('shows nothing when the tenant never had a deposit, or the list cannot be read', async () => {
    forResident.mockReturnValue(throwError(() => new Error('403')));
    expect((await render()).textContent?.trim()).toBe('');
  });

  it('shows the history of a settled deposit once it is unfolded, with no actions', async () => {
    forResident.mockReturnValue(of([summary({ leaseStatus: 'ENDED', held: '5000.00', refunded: '5000.00' })]));
    api.forLease.mockReturnValue(of(ledger('0.00', [REFUND])));
    const host = await render();
    expect(api.forLease).not.toHaveBeenCalled();

    button(host, 'Show settled (1)')?.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(host.textContent).toContain('Returned at move-out');
    expect(button(host, 'Refund')).toBeUndefined();
    expect(button(host, 'Apply to bill')).toBeUndefined();
  });

  it('refunds from the profile with the lease dialog, then refreshes the totals and the page', async () => {
    forResident.mockReturnValue(of([summary({ leaseStatus: 'ENDED', heldBalance: '5000.00', held: '5000.00' })]));
    api.refund.mockReturnValue(of(ledger('0.00', [REFUND])));
    const host = await render();
    let changes = 0;
    fixture.componentInstance.changed.subscribe(() => (changes += 1));

    button(host, 'Refund')?.click();
    fixture.detectChanges();
    await fixture.whenStable();
    const note = document.body.querySelector('#deposit-refund-note') as HTMLTextAreaElement;
    note.value = 'Returned at move-out';
    note.dispatchEvent(new Event('input'));
    forResident.mockReturnValue(of([summary({ leaseStatus: 'ENDED', held: '5000.00', refunded: '5000.00' })]));
    button(document.body, 'Record refund')?.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(api.refund).toHaveBeenCalledWith('lease-1', expect.objectContaining({ amount: 5000, note: 'Returned at move-out' }));
    expect(changes).toBe(1);
    expect(host.textContent).toContain('Nothing held now');
    expect(button(host, 'Show settled (1)')).toBeDefined();
  });

  it('opens Apply to bill for the lease', async () => {
    forResident.mockReturnValue(of([summary({ heldBalance: '5000.00' })]));
    const host = await render();

    button(host, 'Apply to bill')?.click();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(document.body.textContent).toContain('Unit 103 · Lauren Tan');
  });

  it('hides both actions from someone who cannot record payments', async () => {
    permissions = ['leases:view'];
    forResident.mockReturnValue(of([summary({ heldBalance: '5000.00' })]));
    const host = await render();

    expect(button(host, 'Refund')).toBeUndefined();
    expect(button(host, 'Apply to bill')).toBeUndefined();
    expect(button(host, 'History')).toBeDefined();
  });
});
