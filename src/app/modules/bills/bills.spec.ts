import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import { of } from 'rxjs';

import { AuthService } from '../../core/auth/auth.service';
import type { BillListItem } from '../../core/models/bill.types';
import { ConfirmService } from '../../shared/ui/confirm/confirm.service';
import { PropertiesService } from '../properties/services/properties.service';
import { Bills } from './bills';
import { BillsService } from './services/bills.service';

function bill(overrides: Partial<BillListItem> = {}): BillListItem {
  return {
    id: 'bill-1',
    type: 'RENT',
    amount: '8500.00',
    dueDate: '2020-01-01',
    status: 'UNPAID',
    paidAt: null,
    notes: null,
    leaseId: 'lease-1',
    createdAt: '2019-12-01T00:00:00.000Z',
    updatedAt: '2019-12-01T00:00:00.000Z',
    utilityDetail: null,
    chargeName: null,
    label: 'Rent',
    paidAmount: '0.00',
    balance: '8500.00',
    lease: {
      id: 'lease-1',
      resident: { id: 't-1', firstName: 'Ana', lastName: 'Cruz' },
      unit: { id: 'u-1', unitNo: '4A', property: { id: 'p-1', name: 'Mabini' } },
    },
    ...overrides,
  };
}

const CANCELLED = bill({
  status: 'CANCELLED',
  balance: '0.00',
  cancelledAt: '2026-12-01T02:00:00.000Z',
  cancellationReason: 'Billed twice',
  cancelledByName: 'Olive Reyes',
});

const bucket = { count: 0, amountDue: '0.00' };

describe('Bills', { timeout: 15_000 }, () => {
  const api = { list: vi.fn(), summary: vi.fn(), cancel: vi.fn() };
  let permissions: string[];
  let fixture: ComponentFixture<Bills>;

  async function render(rows: BillListItem[], query: Record<string, string> = {}): Promise<HTMLElement> {
    api.list.mockReturnValue(of({ data: rows, meta: { total: rows.length, page: 1, limit: 10, lastPage: 1 } }));
    api.summary.mockReturnValue(of({ unpaid: bucket, overdue: bucket, dueToday: bucket }));
    const params = convertToParamMap(query);
    await TestBed.configureTestingModule({
      imports: [Bills],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: params }, queryParamMap: of(params) } },
        { provide: BillsService, useValue: api },
        { provide: PropertiesService, useValue: { listAll: () => of([]) } },
        { provide: AuthService, useValue: { can: (permission: string) => permissions.includes(permission) } },
        { provide: MessageService, useValue: { add: vi.fn() } },
        { provide: ConfirmService, useValue: { danger: vi.fn() } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(Bills);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  const row = (host: HTMLElement) => (host.querySelector('tbody tr')?.textContent ?? '').replace(/\s+/g, ' ');
  const overflow = (host: HTMLElement) => host.querySelector<HTMLButtonElement>('button[aria-haspopup="menu"][aria-label^="More actions"]');

  beforeEach(() => {
    permissions = ['bills:view', 'bills:cancel', 'payments:view'];
  });

  afterEach(() => {
    fixture?.destroy();
    vi.clearAllMocks();
    TestBed.resetTestingModule();
  });

  it('offers Cancel bill on an unpaid bill to a role holding bills:cancel alone', async () => {
    const host = await render([bill()]);

    overflow(host)?.click();

    expect(fixture.componentInstance.overflowItems().map((item) => item.label)).toEqual(['Cancel bill']);
  });

  it('does not offer it to a role that only manages bills', async () => {
    permissions = ['bills:view', 'bills:manage'];

    expect(overflow(await render([bill()]))).toBeNull();
  });

  it.each([
    ['partly paid', bill({ paidAmount: '500.00', balance: '8000.00' })],
    ['paid', bill({ status: 'PAID', paidAmount: '8500.00', balance: '0.00' })],
    ['cancelled', CANCELLED],
  ])('does not offer it on a %s bill', async (_name, row) => {
    expect(overflow(await render([row]))).toBeNull();
  });

  it('cancels from the menu, then reloads the list and the totals', async () => {
    const host = await render([bill()]);
    api.cancel.mockReturnValue(of(CANCELLED));
    overflow(host)?.click();
    fixture.componentInstance.overflowItems()[0].command?.({});
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const reason = document.body.querySelector('#cancel-bill-reason') as HTMLTextAreaElement;
    reason.value = 'Billed twice';
    reason.dispatchEvent(new Event('input'));
    document.body.querySelector<HTMLButtonElement>('button[form="cancel-bill-form"]')?.click();

    expect(api.cancel).toHaveBeenCalledWith('bill-1', 'Billed twice');
    expect(api.list).toHaveBeenCalledTimes(2);
    expect(api.summary).toHaveBeenCalledTimes(2);
  });

  it('shows a cancelled bill with its reason and who cancelled it, never as overdue', async () => {
    const text = row(await render([CANCELLED], { status: 'CANCELLED' }));

    expect(text).toContain('Cancelled');
    expect(text).toContain('Billed twice');
    expect(text).toContain('Olive Reyes ·');
    expect(text).toContain('Dec 1, 2026');
    expect(text).not.toContain('Overdue');
    expect(text).not.toContain('Payments');
  });

  it('asks the API for cancelled bills on the Cancelled tab, and from a ?status= link', async () => {
    await render([bill()]);
    fixture.componentInstance.setQuickFilter('cancelled');

    expect(api.list).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'CANCELLED', page: 1 }));
    expect(fixture.componentInstance.quickFilter()).toBe('cancelled');

    fixture.destroy();
    TestBed.resetTestingModule();
    api.list.mockClear();
    await render([CANCELLED], { status: 'CANCELLED' });

    expect(api.list).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ status: 'CANCELLED' }));
    expect(fixture.componentInstance.quickFilter()).toBe('cancelled');
  });

  it('ignores a ?status= it does not know', async () => {
    await render([bill()], { status: 'toString' });

    expect(fixture.componentInstance.quickFilter()).toBe('all');
  });
});
