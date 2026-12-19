import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import type { ResidentDepositSummary } from '../../../../core/models/deposit.types';
import { DepositsService } from '../../../leases/services/deposits.service';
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
  const forResident = vi.fn();
  let fixture: ComponentFixture<ResidentDeposits>;

  async function render(): Promise<HTMLElement> {
    await TestBed.configureTestingModule({
      imports: [ResidentDeposits],
      providers: [provideRouter([]), { provide: DepositsService, useValue: { forResident } }],
    }).compileComponents();
    fixture = TestBed.createComponent(ResidentDeposits);
    fixture.componentRef.setInput('residentId', 'resident-1');
    fixture.detectChanges();
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  afterEach(() => {
    fixture.destroy();
    vi.clearAllMocks();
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
});
