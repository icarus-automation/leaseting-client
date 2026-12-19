import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { MessageService } from 'primeng/api';
import { NEVER, of, throwError } from 'rxjs';

import { AuthService } from '../../../../core/auth/auth.service';
import type { LeaseMoveOutSummary } from '../../../../core/models/lease.types';
import { ConfirmService } from '../../../../shared/ui/confirm/confirm.service';
import { LeasesService } from '../../services/leases.service';
import { EndLeaseDialog } from './end-lease-dialog';

const CLEAR: LeaseMoveOutSummary = { heldDeposit: '0.00', unpaidBills: { count: 0, balance: '0.00' } };
const HOLDING: LeaseMoveOutSummary = { heldDeposit: '5000.00', unpaidBills: { count: 2, balance: '3200.00' } };

describe('EndLeaseDialog', () => {
  const leases = { moveOutSummary: vi.fn(), terminate: vi.fn() };
  const router = { navigate: vi.fn() };
  let permissions: string[];
  let fixture: ComponentFixture<EndLeaseDialog>;
  let endings: number;

  async function open(summary = of(HOLDING)): Promise<void> {
    leases.moveOutSummary.mockReturnValue(summary);
    leases.terminate.mockReturnValue(of({}));
    await TestBed.configureTestingModule({
      imports: [EndLeaseDialog],
      providers: [
        { provide: LeasesService, useValue: leases },
        { provide: Router, useValue: router },
        { provide: AuthService, useValue: { canAll: (codes: string[]) => codes.every((code) => permissions.includes(code)) } },
        { provide: MessageService, useValue: { add: vi.fn() } },
        { provide: ConfirmService, useValue: { danger: vi.fn() } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(EndLeaseDialog);
    endings = 0;
    fixture.componentInstance.leaseEnded.subscribe(() => (endings += 1));
    fixture.componentRef.setInput('lease', { id: 'lease-1', tenant: 'Ana Cruz', unitNo: '4A' });
    fixture.componentRef.setInput('visible', true);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const text = () => (document.body.textContent ?? '').replace(/\s+/g, ' ');
  const button = (label: string) =>
    [...document.body.querySelectorAll('button')].find((candidate) => candidate.textContent?.trim() === label);

  function click(label: string): void {
    button(label)?.click();
    fixture.detectChanges();
  }

  beforeEach(() => {
    permissions = ['leases:view', 'payments:view', 'payments:record'];
  });

  afterEach(() => {
    fixture.destroy();
    vi.resetAllMocks();
  });

  it('mentions the held deposit and the unpaid bills before ending', async () => {
    await open();

    expect(leases.moveOutSummary).toHaveBeenCalledWith('lease-1');
    expect(text()).toContain('₱5,000.00 deposit held');
    expect(text()).toContain('₱3,200.00 owed on 2 unpaid bills');
    expect(leases.terminate).not.toHaveBeenCalled();
  });

  it('waits for the deposit and bills before it can be confirmed', async () => {
    await open(NEVER);

    expect(button('End lease')?.disabled).toBe(true);
  });

  it('offers to settle a deposit still held once the lease ends, and opens the lease', async () => {
    await open();
    click('End lease');

    expect(leases.terminate).toHaveBeenCalledWith('lease-1');
    expect(endings).toBe(1);
    expect(fixture.componentInstance.visible()).toBe(true);
    expect(text()).toContain('This lease still holds a ₱5,000.00 deposit.');

    click('Settle deposit');
    expect(router.navigate).toHaveBeenCalledWith(['/leases', 'lease-1']);
    expect(fixture.componentInstance.visible()).toBe(false);
  });

  it('says who can settle it when the viewer cannot record payments', async () => {
    permissions = ['leases:view', 'leases:manage'];
    await open();
    click('End lease');

    expect(text()).toContain('Someone who can record payments');
    expect(button('Settle deposit')).toBeUndefined();
  });

  it('closes after ending a lease that holds nothing', async () => {
    await open(of(CLEAR));
    expect(text()).toContain('No deposit held and no unpaid bills.');

    click('End lease');
    expect(endings).toBe(1);
    expect(fixture.componentInstance.visible()).toBe(false);
  });

  it('says when the deposit and bills could not be checked, and stays open when ending fails', async () => {
    await open(throwError(() => new Error('offline')));
    expect(text()).toContain('Could not check for a held deposit or unpaid bills.');

    leases.terminate.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 409, error: { statusCode: 409, message: 'Lease already ended' } })),
    );
    click('End lease');

    expect(text()).toContain('Lease already ended');
    expect(endings).toBe(0);
    expect(fixture.componentInstance.visible()).toBe(true);
  });
});
