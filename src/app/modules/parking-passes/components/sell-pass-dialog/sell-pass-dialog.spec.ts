import { HttpErrorResponse } from '@angular/common/http';
import { Component, input, model } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { DatePicker } from 'primeng/datepicker';
import { type Observable, of, throwError } from 'rxjs';

import { AuthService } from '../../../../core/auth/auth.service';
import type { Permission } from '../../../../core/auth/permissions';
import type { PaymentDestinationChoice } from '../../../../core/models/payment-destination.types';
import { FormDialog } from '../../../../shared/ui/form-dialog/form-dialog';
import { LeasesService } from '../../../leases/services/leases.service';
import { ParkingPassesService } from '../../services/parking-passes.service';
import { SellPassDialog } from './sell-pass-dialog';

@Component({
  selector: 'app-form-dialog',
  template: '<ng-content /><ng-content select="[dialog-footer]" />',
})
class FormDialogStub {
  readonly visible = model(false);
  readonly heading = input('');
  readonly subheading = input<string | null>(null);
  readonly width = input('');
  readonly dirty = input(false);

  requestClose(): void {
    this.visible.set(false);
  }
}

const BRICKSTONE = { id: 'p-1', name: 'Brickstone' };
const GCASH: PaymentDestinationChoice = {
  id: 'dest-1',
  displayName: 'GCash Main',
  type: 'E_WALLET',
  providerName: 'GCash',
  maskedNumber: '•••• 7907',
  propertyId: null,
};
const PRICES = {
  propertyId: 'p-1',
  graceDays: 0,
  prices: [{ vehicleTypeId: 'v-1', vehicleTypeName: 'Car', amount: '1500.00' }],
};

function failed(status: number): Observable<never> {
  return throwError(() => new HttpErrorResponse({ status }));
}

describe('SellPassDialog', () => {
  const passes = {
    sellProperties: vi.fn(),
    sellDestinations: vi.fn(),
    prices: vi.fn(),
    sell: vi.fn(),
  };
  const leases = { list: vi.fn() };
  let held: Permission[];
  let fixture: ComponentFixture<SellPassDialog>;
  let component: SellPassDialog;

  async function open(): Promise<void> {
    await TestBed.configureTestingModule({
      imports: [SellPassDialog],
      providers: [
        provideRouter([]),
        { provide: ParkingPassesService, useValue: passes },
        { provide: LeasesService, useValue: leases },
        { provide: AuthService, useValue: { can: (code: Permission) => held.includes(code) } },
      ],
    })
      .overrideComponent(SellPassDialog, {
        remove: { imports: [FormDialog] },
        add: { imports: [FormDialogStub] },
      })
      .compileComponents();

    fixture = TestBed.createComponent(SellPassDialog);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('visible', true);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  function tryAgainButtons(): HTMLButtonElement[] {
    return [...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('button')].filter(
      (button) => button.textContent?.trim() === 'Try again',
    );
  }

  beforeEach(() => {
    held = ['parking_passes:sell'];
    passes.sellProperties.mockReturnValue(of([BRICKSTONE]));
    passes.sellDestinations.mockReturnValue(of([GCASH]));
    passes.prices.mockReturnValue(of(PRICES));
    passes.sell.mockReturnValue(of({ id: 'pass-1' }));
    leases.list.mockReturnValue(of({ data: [] }));
  });

  afterEach(() => {
    fixture?.destroy();
    vi.clearAllMocks();
  });

  it('sells online with Sell parking passes alone, through the pass lookups', async () => {
    await open();
    const saved = vi.fn();
    component.saved.subscribe(saved);

    component.form.controls.propertyId.setValue('p-1');
    fixture.detectChanges();
    expect(component.propertyDestinations()).toEqual([GCASH]);
    expect(leases.list).not.toHaveBeenCalled();

    component.form.patchValue({
      vehicleTypeId: 'v-1',
      plate: 'ABC-123',
      holderName: 'Ada Santos',
      payment: { method: 'ONLINE', destinationId: 'dest-1' },
    });
    component.submit();

    expect(passes.sell).toHaveBeenCalledWith(
      expect.objectContaining({ propertyId: 'p-1', vehicleTypeId: 'v-1', method: 'ONLINE', destinationId: 'dest-1' }),
    );
    expect(saved).toHaveBeenCalled();
    expect(text()).not.toContain('Insufficient permissions');
  });

  it('keeps properties and prices working when destinations fail, and says so under Payment', async () => {
    passes.sellDestinations.mockReturnValue(failed(500));
    await open();

    component.form.controls.propertyId.setValue('p-1');
    fixture.detectChanges();

    expect(component.propertyOptions()).toEqual([{ label: 'Brickstone', value: 'p-1' }]);
    expect(component.typeOptions()).toHaveLength(1);
    expect(text()).toContain("Couldn't load online destinations. Reopen this dialog to try again.");
  });

  it('keeps destinations when properties fail, and Try again loads them', async () => {
    passes.sellProperties.mockReturnValueOnce(failed(500));
    await open();

    expect(text()).toContain("Couldn't load properties.");
    expect(component.destinations()).toEqual([GCASH]);

    tryAgainButtons()[0].click();
    fixture.detectChanges();

    expect(passes.sellProperties).toHaveBeenCalledTimes(2);
    expect(component.propertyOptions()).toEqual([{ label: 'Brickstone', value: 'p-1' }]);
    expect(text()).not.toContain("Couldn't load properties.");
  });

  it('sends a refused role to an admin instead of offering Try again, and still loads leases', async () => {
    held = ['parking_passes:sell', 'leases:view'];
    passes.prices.mockReturnValue(failed(403));
    await open();

    component.form.controls.propertyId.setValue('p-1');
    fixture.detectChanges();

    expect(text()).toContain("Your role can't load pass prices. Ask an admin to check its permissions.");
    expect(tryAgainButtons()).toHaveLength(0);
    expect(leases.list).toHaveBeenCalledWith(expect.objectContaining({ propertyId: 'p-1' }));
  });

  describe('start date', () => {
    const picker = () => fixture.debugElement.query(By.directive(DatePicker))?.componentInstance as DatePicker | undefined;
    const pick = (year: number, month: number, day: number) => {
      component.form.controls.startDate.setValue(new Date(year, month - 1, day));
      fixture.detectChanges();
    };
    const fillSale = () => {
      component.form.controls.propertyId.setValue('p-1');
      component.form.patchValue({ vehicleTypeId: 'v-1', plate: 'ABC-123', holderName: 'Ada Santos' });
      fixture.detectChanges();
    };
    const sentPayload = () => passes.sell.mock.calls[0][0] as Record<string, unknown>;

    beforeEach(() => {
      // 1am on Dec 24 in Manila, still Dec 23 in UTC.
      vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-23T17:00:00.000Z') });
      held = ['parking_passes:sell', 'parking_passes:administer'];
    });

    afterEach(() => vi.useRealTimers());

    it('hides the picker from a role that only sells, and sells for today', async () => {
      held = ['parking_passes:sell'];
      await open();
      fillSale();

      expect(picker()).toBeUndefined();
      expect(text()).not.toContain('Start / purchase date');
      component.submit();
      expect(sentPayload()).not.toHaveProperty('startDate');
    });

    it('starts on Manila today, allows no later day, and sends no date for today', async () => {
      await open();
      fillSale();

      const input = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('#pass-start-date');
      expect(input?.value).toBe('Dec 24, 2026');
      expect(picker()?.maxDate).toEqual(new Date(2026, 11, 24));
      expect(picker()?.minDate).toBeFalsy();
      expect(text()).toContain('Covers Dec 24, 2026 – Jan 24, 2027');
      expect(component.coverageWarning()).toBeNull();
      component.submit();
      // An API from before backdating refuses the field, so a sale for today leaves it out.
      expect(sentPayload()).not.toHaveProperty('startDate');
    });

    it('previews and sends the picked day', async () => {
      await open();
      fillSale();
      pick(2026, 12, 21);

      expect(text()).toContain('Covers Dec 21, 2026 – Jan 21, 2027');
      expect(component.coverageWarning()).toBeNull();
      component.submit();
      expect(sentPayload()).toMatchObject({ startDate: '2026-12-21', plate: 'ABC-123' });
    });

    it('warns that an ended month saves as expired, and that a linked pass gets overdue bills', async () => {
      await open();
      fillSale();
      pick(2026, 10, 31);

      expect(text()).toContain('Covers Oct 31, 2026 – Nov 30, 2026');
      expect(text()).toContain('This coverage ended on Nov 30, 2026. The pass will save as expired, shown as Lapsed.');
      expect(text()).not.toContain('Overdue bills');

      component.form.controls.leaseId.setValue('lease-1');
      fixture.detectChanges();
      expect(text()).toContain('Overdue bills will be raised for the months due since then.');
      component.submit();
      expect(sentPayload()).toMatchObject({ startDate: '2026-10-31', leaseId: 'lease-1' });
    });

    it('says a month within the property grace days keeps the pass valid', async () => {
      passes.prices.mockReturnValue(of({ ...PRICES, graceDays: 5 }));
      await open();
      fillSale();
      pick(2026, 11, 20);

      expect(text()).toContain('This coverage ended on Dec 20, 2026. The pass stays valid until Dec 25, 2026 on its grace days.');
    });

    it('refuses a later day or no day, and shows no coverage for it', async () => {
      await open();
      fillSale();
      pick(2026, 12, 25);
      component.submit();
      fixture.detectChanges();

      expect(text()).toContain("The date can't be after today.");
      expect(text()).not.toContain('Covers');

      component.form.controls.startDate.setValue(null);
      component.submit();
      fixture.detectChanges();
      expect(text()).toContain('Pick a date.');
      expect(passes.sell).not.toHaveBeenCalled();
    });
  });

  it('says when the seller has no property to sell at', async () => {
    passes.sellProperties.mockReturnValue(of([]));
    await open();

    expect(text()).toContain('You have no properties to sell passes at. Ask an admin for access to one.');
  });
});
