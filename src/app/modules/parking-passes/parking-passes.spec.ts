import { Component, input, model, output } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { MenuItem } from 'primeng/api';
import { MessageService } from 'primeng/api';
import { type Observable, of, throwError } from 'rxjs';

import { AuthService } from '../../core/auth/auth.service';
import type { Permission } from '../../core/auth/permissions';
import type { Paginated } from '../../core/models/api.types';
import type { ParkingPassBill, ParkingPassListItem, SellPassProperty } from '../../core/models/parking-pass.types';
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
  readonly pass = input<ParkingPassListItem | null>(null);
  readonly saved = output<void>();
}

const PAGE_SIZE = 50;

/** One page of `total` passes, holding `rows`. */
function pageOf(rows: ParkingPassListItem[], page = 1, total = rows.length): Paginated<ParkingPassListItem> {
  return { data: rows, meta: { page, limit: PAGE_SIZE, total, lastPage: Math.max(1, Math.ceil(total / PAGE_SIZE)) } };
}

function pass(overrides: Partial<ParkingPassListItem> = {}): ParkingPassListItem {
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
    openBills: [],
    latestPayment: null,
    anchorDay: null,
    hasUnrefundedPayment: false,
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

  async function render(rows: ParkingPassListItem[], total = rows.length): Promise<void> {
    passes.list.mockReturnValue(of(pageOf(rows, 1, total)));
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

  it('offers Refund only while a payment has money left', async () => {
    await render([pass({ endedAt: '2026-12-01T00:00:00.000Z', hasUnrefundedPayment: true })]);
    expect(menuLabels()).toEqual(['Refund']);
    fixture.destroy();

    await render([pass({ endedAt: '2026-12-01T00:00:00.000Z' })]);
    expect(menuLabels()).toBeUndefined();
  });

  describe('pages', () => {
    const range = () =>
      (fixture.nativeElement as HTMLElement).querySelector('app-pagination p')?.textContent?.trim();
    const askedPages = () => passes.list.mock.calls.map(([query]) => (query as { page: number }).page);
    const open = (page: number) => {
      fixture.componentInstance.openPage(page, document.createElement('div'));
      fixture.detectChanges();
    };

    it('asks for one page at a time and shows the full count', async () => {
      await render([pass()], 120);
      expect(range()).toBe('1-50 of 120 passes');

      passes.list.mockReturnValue(of(pageOf([pass({ plateDisplay: 'LAST 1' })], 3, 120)));
      open(3);
      expect(passes.list).toHaveBeenLastCalledWith(expect.objectContaining({ page: 3, limit: PAGE_SIZE }));
      expect(range()).toBe('101-120 of 120 passes');
      expect((fixture.nativeElement as HTMLElement).querySelector('tbody')?.textContent).toContain('LAST 1');
    });

    it('hides the pager while every pass fits on one page', async () => {
      await render([pass()]);
      expect(range()).toBeUndefined();
    });

    it('stays on the page after an action, and goes back to page 1 for a new filter', async () => {
      await render([pass()], 120);
      passes.list.mockReturnValue(of(pageOf([pass()], 2, 120)));
      open(2);
      fixture.componentInstance.onRenewed();
      fixture.componentInstance.propertyControl.setValue('p-1');

      expect(askedPages()).toEqual([1, 2, 2, 1]);
      expect(passes.list).toHaveBeenLastCalledWith(expect.objectContaining({ propertyId: 'p-1' }));
    });

    it('steps back when the open page no longer exists', async () => {
      await render([pass()], 51);
      passes.list.mockReturnValueOnce(of(pageOf([], 2, 50))).mockReturnValueOnce(of(pageOf([pass()], 1, 50)));
      open(2);

      expect(askedPages()).toEqual([1, 2, 1]);
      expect(fixture.componentInstance.items()).toHaveLength(1);
    });

    it('keeps the rows on screen when another page fails, and retries that page', async () => {
      await render([pass()], 120);
      passes.list.mockReturnValueOnce(throwError(() => new Error('offline')));
      open(2);

      expect(fixture.componentInstance.error()).toBe('Could not load parking passes.');
      expect(range()).toBe('1-50 of 120 passes');
      fixture.componentInstance.load();
      expect(askedPages()).toEqual([1, 2, 2]);
    });
  });

  describe('property filter', () => {
    function filterLabels(): string[] {
      return fixture.componentInstance.propertyOptions().map((option) => option.label);
    }

    it('shows the day the latest month was paid, not the day it was entered', async () => {
      await render([pass({ latestPayment: { amount: '1500.00', paidAt: '2026-12-21T00:00:00.000Z' } })]);

      const page = (fixture.nativeElement as HTMLElement).textContent ?? '';
      expect(page.replace(/\s+/g, ' ')).toContain('₱1,500.00 · paid Dec 21, 2026');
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
