import { Component, input, model } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { DatePicker } from 'primeng/datepicker';
import { of } from 'rxjs';

import { AuthService } from '../../../../core/auth/auth.service';
import type { Permission } from '../../../../core/auth/permissions';
import type { ParkingPass } from '../../../../core/models/parking-pass.types';
import { FormDialog } from '../../../../shared/ui/form-dialog/form-dialog';
import { ParkingPassesService } from '../../services/parking-passes.service';
import { RenewPassDialog } from './renew-pass-dialog';

@Component({
  selector: 'app-form-dialog',
  template: '<ng-content /><ng-content select="[dialog-footer]" />',
})
class FormDialogStub {
  readonly visible = model(false);
  readonly heading = input('');
  readonly subheading = input<string | null>(null);
  readonly dirty = input(false);

  requestClose(): void {
    this.visible.set(false);
  }
}

const PASS = {
  id: 'pass-1',
  plateDisplay: 'ABC-123',
  propertyId: 'p-1',
  paidUntil: '2026-11-10',
  graceDays: 0,
  autoRenew: false,
  payments: [{ periodEnd: '2026-11-10', anchorDay: 10 }],
} as ParkingPass;

describe('RenewPassDialog payment date', () => {
  const passes = { sellDestinations: vi.fn(), renew: vi.fn() };
  let held: Permission[];
  let fixture: ComponentFixture<RenewPassDialog>;
  let component: RenewPassDialog;

  async function open(pass: ParkingPass = PASS): Promise<void> {
    await TestBed.configureTestingModule({
      imports: [RenewPassDialog],
      providers: [
        { provide: ParkingPassesService, useValue: passes },
        { provide: AuthService, useValue: { can: (code: Permission) => held.includes(code) } },
      ],
    })
      .overrideComponent(RenewPassDialog, { remove: { imports: [FormDialog] }, add: { imports: [FormDialogStub] } })
      .compileComponents();

    fixture = TestBed.createComponent(RenewPassDialog);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('pass', pass);
    fixture.componentRef.setInput('visible', true);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';
  const picker = () => fixture.debugElement.query(By.directive(DatePicker))?.componentInstance as DatePicker | undefined;
  const pick = (year: number, month: number, day: number) => {
    component.form.controls.paymentDate.setValue(new Date(year, month - 1, day));
    fixture.detectChanges();
  };
  const sent = () => passes.renew.mock.calls[0] as [string, Record<string, unknown>];

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-24T02:00:00.000Z') });
    held = ['parking_passes:sell', 'parking_passes:administer'];
    passes.sellDestinations.mockReturnValue(of([]));
    passes.renew.mockReturnValue(of(PASS));
  });

  afterEach(() => {
    fixture?.destroy();
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it('hides the picker from a role that only sells, and renews for today', async () => {
    held = ['parking_passes:sell'];
    await open();

    expect(picker()).toBeUndefined();
    expect(text()).toContain('A lapsed pass starts again today.');
    component.submit();
    expect(sent()).toEqual(['pass-1', { method: 'CASH' }]);
  });

  it('starts on today, allows no later day, and sends no date for today', async () => {
    await open();

    const input = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('#renew-payment-date');
    expect(input?.value).toBe('Dec 24, 2026');
    expect(picker()?.maxDate).toEqual(new Date(2026, 11, 24));
    expect(text()).toContain('Covers Dec 24, 2026 – Jan 24, 2027');
    component.submit();
    expect(sent()[1]).not.toHaveProperty('paymentDate');
  });

  it('continues from paid-through when the pass still covered the picked day, and warns that month is over', async () => {
    await open({ ...PASS, autoRenew: true });
    pick(2026, 11, 9);

    expect(text()).toContain('Covers Nov 11, 2026 – Dec 10, 2026');
    expect(text()).toContain('This coverage ended on Dec 10, 2026. The pass will save as expired, shown as Lapsed.');
    expect(text()).toContain('Overdue bills will be raised for the months due since then.');
    component.submit();
    expect(sent()).toEqual(['pass-1', { method: 'CASH', paymentDate: '2026-11-09' }]);
  });

  it('starts a lapsed pass over on the picked day', async () => {
    await open();
    pick(2026, 12, 1);

    expect(text()).toContain('Covers Dec 1, 2026 – Jan 1, 2027');
    expect(component.coverageWarning()).toBeNull();
    component.submit();
    expect(sent()[1]).toMatchObject({ paymentDate: '2026-12-01' });
  });

  it('refuses a later day', async () => {
    await open();
    pick(2026, 12, 25);
    component.submit();
    fixture.detectChanges();

    expect(text()).toContain("The date can't be after today.");
    expect(passes.renew).not.toHaveBeenCalled();
  });
});
