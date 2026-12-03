import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import type { ResidentDepositSummary } from '../../../../core/models/deposit.types';
import { DepositsService } from '../../../leases/services/deposits.service';
import { ResidentDeposits, depositLeases } from './resident-deposits';

const summary = (overrides: Partial<ResidentDepositSummary>): ResidentDepositSummary => ({
  leaseId: 'lease-1',
  unitNo: '103',
  propertyName: 'Brickstone',
  heldBalance: '0.00',
  pendingAmount: '0.00',
  ...overrides,
});

describe('depositLeases', () => {
  it('keeps leases holding money or owed a deposit', () => {
    const leases = depositLeases([
      summary({ leaseId: 'held', heldBalance: '5000.00' }),
      summary({ leaseId: 'owed', pendingAmount: '1000.00' }),
      summary({ leaseId: 'empty' }),
    ]);
    expect(leases.map((lease) => lease.leaseId)).toEqual(['held', 'owed']);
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

  it('totals what is held and notes deposits still owed', async () => {
    forResident.mockReturnValue(of([summary({ heldBalance: '18000.00', pendingAmount: '1000.00' })]));
    const text = (await render()).textContent ?? '';

    expect(forResident).toHaveBeenCalledWith('resident-1');
    expect(text).toContain('Deposits held');
    expect(text).toContain('₱18,000.00');
    expect(text).toContain('₱1,000.00 still owed');
  });

  it('shows nothing when nothing is held, or the list cannot be read', async () => {
    forResident.mockReturnValue(throwError(() => new Error('403')));
    expect((await render()).textContent?.trim()).toBe('');
  });
});
