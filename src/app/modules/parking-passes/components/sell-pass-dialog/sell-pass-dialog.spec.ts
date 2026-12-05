import { HttpErrorResponse } from '@angular/common/http';
import { Component, input, model } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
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

  it('says when the seller has no property to sell at', async () => {
    passes.sellProperties.mockReturnValue(of([]));
    await open();

    expect(text()).toContain('You have no properties to sell passes at. Ask an admin for access to one.');
  });
});
