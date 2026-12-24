import { Component, input, model, output } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { MenuItem } from 'primeng/api';
import { MessageService } from 'primeng/api';
import { type Observable, of } from 'rxjs';

import { AuthService } from '../../core/auth/auth.service';
import type { Permission } from '../../core/auth/permissions';
import type { ParkingPass, ParkingPassBill, ParkingPassPayment, SellPassProperty } from '../../core/models/parking-pass.types';
import { ConfirmService } from '../../shared/ui/confirm/confirm.service';
import { PropertiesService } from '../properties/services/properties.service';
import { ChangePlateDialog } from './components/change-plate-dialog/change-plate-dialog';
import { EndPassDialog } from './components/end-pass-dialog/end-pass-dialog';
import { RefundPassDialog } from './components/refund-pass-dialog/refund-pass-dialog';
import { RenewPassDialog } from './components/renew-pass-dialog/renew-pass-dialog';
import { SellPassDialog } from './components/sell-pass-dialog/sell-pass-dialog';
import { ParkingPasses } from './parking-passes';
import { ParkingPassesService } from './services/parking-passes.service';

@Component({
  selector: 'app-sell-pass-dialog, app-renew-pass-dialog, app-change-plate-dialog, app-end-pass-dialog, app-refund-pass-dialog',
  template: '',
})
class PassDialogStub {
  readonly visible = model(false);
  readonly pass = input<ParkingPass | null>(null);
  readonly saved = output<void>();
}

function pass(overrides: Partial<ParkingPass> = {}): ParkingPass {
  return {
    id: 'pass-1',
    plateDisplay: 'ABC 123',
    plateKey: 'ABC123',
    holderName: 'Ada Santos',
    holderContact: null,
    propertyId: 'p-1',
    propertyName: 'Brickstone',
    vehicleTypeId: 'v-1',
    vehicleTypeName: 'Car',
    leaseId: null,
    ownershipId: null,
    paidUntil: '2026-12-31',
    graceDays: 0,
    valid: true,
    autoRenew: false,
    endedAt: null,
    endReason: null,
    cardUid: '490FA779',
    payments: [],
    openBills: [],
    ...overrides,
  };
}

function openBill(id: string, dueDate: string): ParkingPassBill {
  return {
    id,
    amount: '1500.00',
    paidAmount: '0.00',
    balance: '1500.00',
    dueDate,
    billingPeriod: null,
    needsReview: false,
    reviewReason: null,
  };
}

describe('ParkingPasses cards', () => {
  const noProperties = (): Observable<SellPassProperty[]> => of([]);
  const passes = { list: vi.fn(), setAutoRenew: vi.fn(), unlinkCard: vi.fn(), sellProperties: vi.fn(noProperties) };
  const propertiesApi = { listAll: vi.fn(noProperties) };
  const confirm = { danger: vi.fn() };
  let held: Permission[];
  let fixture: ComponentFixture<ParkingPasses>;

  async function render(rows: ParkingPass[]): Promise<void> {
    passes.list.mockReturnValue(of(rows));
    fixture = TestBed.createComponent(ParkingPasses);
    await fixture.whenStable();
    fixture.detectChanges();
  }

  /** Opens a row's menu the way its button does. Undefined when the row offers no actions. */
  function menuLabels(plate = 'ABC 123'): string[] | undefined {
    const button = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      `button[aria-label="Actions for ${plate}"]`,
    );
    if (!button) return undefined;
    button.click();
    return items().map((item) => item.label ?? '');
  }

  function items(): MenuItem[] {
    return fixture.componentInstance.overflowItems();
  }

  beforeEach(async () => {
    held = ['parking:view', 'parking_passes:administer'];
    await TestBed.configureTestingModule({
      imports: [ParkingPasses],
      providers: [
        provideRouter([]),
        MessageService,
        { provide: ParkingPassesService, useValue: passes },
        { provide: PropertiesService, useValue: propertiesApi },
        { provide: AuthService, useValue: { can: (code: Permission) => held.includes(code) } },
        { provide: ConfirmService, useValue: confirm },
      ],
    })
      .overrideComponent(ParkingPasses, {
        remove: { imports: [SellPassDialog, RenewPassDialog, ChangePlateDialog, EndPassDialog, RefundPassDialog] },
        add: { imports: [PassDialogStub] },
      })
      .compileComponents();
  });

  afterEach(() => {
    fixture?.destroy();
    vi.clearAllMocks();
  });

  it('shows whether a card is linked and its UID', async () => {
    await render([pass(), pass({ id: 'pass-2', plateDisplay: 'XYZ 9', cardUid: null })]);

    const rows = [...(fixture.nativeElement as HTMLElement).querySelectorAll('tbody tr')].map((row) => row.textContent);
    expect(rows[0]).toContain('Linked');
    expect(rows[0]).toContain('490FA779');
    expect(rows[1]).toContain('No card');
  });

  it('shows every due month still owed beside the next bill', async () => {
    const openBills = [openBill('b-1', '2026-01-10'), openBill('b-2', '2026-02-10'), openBill('b-3', '2099-03-10')];
    await render([pass({ leaseId: 'lease-1', autoRenew: true, openBills })]);

    const row = (fixture.nativeElement as HTMLElement).querySelector('tbody tr')?.textContent ?? '';
    expect(row).toContain('2 unpaid bills ₱3,000.00 · oldest due Jan 10, 2026');
    expect(row.replace(/\s+/g, ' ')).toContain('Next bill ₱1,500.00 · due Mar 10, 2099');
  });

  it('asks before turning auto-renew off only when a bill not due yet would be cancelled', async () => {
    const owing = pass({ leaseId: 'lease-1', autoRenew: true, openBills: [openBill('b-1', '2026-01-10')] });
    passes.setAutoRenew.mockReturnValue(of(owing));
    await render([owing]);

    fixture.componentInstance.toggleAutoRenew(owing);
    expect(confirm.danger).not.toHaveBeenCalled();
    expect(passes.setAutoRenew).toHaveBeenCalledWith('pass-1', false);

    fixture.componentInstance.toggleAutoRenew({ ...owing, openBills: [...owing.openBills, openBill('b-2', '2099-03-10')] });
    expect(confirm.danger).toHaveBeenCalledWith(
      expect.objectContaining({ message: expect.stringContaining('Bills already due stay owed') as string }),
    );
  });

  it('offers Unlink card only with parking_passes:administer', async () => {
    await render([pass()]);
    expect(menuLabels()).toContain('Unlink card');
    fixture.destroy();

    held = ['parking:view', 'parking_passes:sell'];
    await render([pass()]);
    expect(menuLabels()).toEqual(['Renew']);
    fixture.destroy();

    held = ['parking:view'];
    await render([pass()]);
    expect(menuLabels()).toBeUndefined();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('490FA779');
  });

  it('offers nothing to unlink on a pass with no card', async () => {
    await render([pass({ cardUid: null })]);

    expect(menuLabels()).not.toContain('Unlink card');
  });

  it('asks first, then unlinks and reloads', async () => {
    passes.unlinkCard.mockReturnValue(of(pass({ cardUid: null })));
    await render([pass()]);
    menuLabels();

    items().find((item) => item.label === 'Unlink card')?.command?.({});
    expect(confirm.danger).toHaveBeenCalledWith(expect.objectContaining({ acceptLabel: 'Unlink card' }));
    expect(passes.unlinkCard).not.toHaveBeenCalled();

    passes.list.mockClear();
    confirm.danger.mock.calls[0][0].onAccept();
    expect(passes.unlinkCard).toHaveBeenCalledWith('pass-1');
    expect(passes.list).toHaveBeenCalled();
  });

  describe('property filter', () => {
    function filterLabels(): string[] {
      return fixture.componentInstance.propertyOptions().map((option) => option.label);
    }

    it('shows the day the latest month was paid, not the day it was entered', async () => {
      const payment = { amount: '1500.00', paidAt: '2026-12-21T00:00:00.000Z', createdAt: '2026-12-24T03:00:00.000Z' };
      await render([pass({ payments: [payment as ParkingPassPayment] })]);

      const page = (fixture.nativeElement as HTMLElement).textContent ?? '';
      expect(page).toContain('paid Dec 21, 2026');
      expect(page).not.toContain('Dec 24, 2026');
    });

    it('lists every property for someone who can view them', async () => {
      held = ['parking:view', 'properties:view', 'parking_passes:sell'];
      propertiesApi.listAll.mockReturnValueOnce(of([{ id: 'p-1', name: 'Brickstone' }]));
      await render([]);

      expect(filterLabels()).toEqual(['All properties', 'Brickstone']);
      expect(passes.sellProperties).not.toHaveBeenCalled();
    });

    it('lists the properties a seller can sell at, without asking for the properties list', async () => {
      held = ['parking:view', 'parking_passes:sell'];
      passes.sellProperties.mockReturnValueOnce(of([{ id: 'p-2', name: 'Lakeview' }]));
      await render([]);

      expect(filterLabels()).toEqual(['All properties', 'Lakeview']);
      expect(propertiesApi.listAll).not.toHaveBeenCalled();
    });

    it('keeps All properties only for a viewer with neither', async () => {
      held = ['parking:view'];
      await render([]);

      expect(filterLabels()).toEqual(['All properties']);
      expect(propertiesApi.listAll).not.toHaveBeenCalled();
      expect(passes.sellProperties).not.toHaveBeenCalled();
    });
  });
});
