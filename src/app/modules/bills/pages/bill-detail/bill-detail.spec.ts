import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import { of } from 'rxjs';

import { AuthService } from '../../../../core/auth/auth.service';
import { KitService } from '../../../../core/kit/kit.service';
import type { BillDetail } from '../../../../core/models/bill.types';
import { ConfirmService } from '../../../../shared/ui/confirm/confirm.service';
import { PaymentDestinationsService } from '../../../settings/services/payment-destinations.service';
import { BillsService } from '../../services/bills.service';
import { BillDetailPage } from './bill-detail';

const UNPAID = {
  id: 'bill-1',
  type: 'OTHER',
  amount: '8500.00',
  dueDate: '2020-01-01',
  status: 'UNPAID',
  notes: null,
  utilityDetail: null,
  label: 'Key deposit',
  paidAmount: '0.00',
  balance: '8500.00',
  payments: [],
  lease: {
    id: 'lease-1',
    resident: { id: 't-1', firstName: 'Ana', lastName: 'Cruz' },
    unit: { id: 'u-1', unitNo: '4A', property: { id: 'p-1', name: 'Mabini' } },
  },
} as unknown as BillDetail;

const CANCELLED: BillDetail = {
  ...UNPAID,
  status: 'CANCELLED',
  balance: '0.00',
  cancelledAt: '2026-12-01T02:00:00.000Z',
  cancellationReason: 'Billed twice',
  cancelledByName: 'Olive Reyes',
};

describe('BillDetailPage', { timeout: 15_000 }, () => {
  const api = { get: vi.fn(), cancel: vi.fn() };
  let permissions: string[];
  let fixture: ComponentFixture<BillDetailPage>;

  async function render(bill: BillDetail): Promise<HTMLElement> {
    api.get.mockReturnValue(of(bill));
    const params = convertToParamMap({ id: bill.id });
    await TestBed.configureTestingModule({
      imports: [BillDetailPage],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: params }, paramMap: of(params) } },
        { provide: BillsService, useValue: api },
        { provide: PaymentDestinationsService, useValue: { list: () => of([]) } },
        { provide: KitService, useValue: { celebrate: vi.fn(), load: vi.fn() } },
        { provide: AuthService, useValue: { can: (permission: string) => permissions.includes(permission) } },
        { provide: MessageService, useValue: { add: vi.fn() } },
        { provide: ConfirmService, useValue: { danger: vi.fn(), proceed: vi.fn() } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(BillDetailPage);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  const text = (host: HTMLElement) => (host.textContent ?? '').replace(/\s+/g, ' ');
  /** The value shown beside a label in the page's lists. */
  const detail = (host: HTMLElement, label: string) =>
    [...host.querySelectorAll('dt')].find((term) => term.textContent?.trim() === label)?.nextElementSibling?.textContent?.trim();
  const button = (host: HTMLElement, label: string) =>
    [...host.querySelectorAll('button')].find((candidate) => candidate.textContent?.trim() === label);

  beforeEach(() => {
    permissions = ['bills:view', 'bills:manage', 'bills:cancel', 'payments:record'];
  });

  afterEach(() => {
    fixture?.destroy();
    vi.clearAllMocks();
    TestBed.resetTestingModule();
  });

  it('shows why, by whom, and when a bill was cancelled, and nothing to pay or change', async () => {
    const host = await render(CANCELLED);
    const shown = text(host);

    expect(detail(host, 'Reason')).toBe('Billed twice');
    expect(detail(host, 'Cancelled by')).toBe('Olive Reyes');
    expect(detail(host, 'Cancelled on')).toContain('Dec 1, 2026');
    expect(shown).not.toContain('Overdue');
    expect(shown).not.toContain('paid in full');
    expect(host.querySelector('app-payment-workspace')).toBeNull();
    expect(button(host, 'Edit amount')).toBeUndefined();
    expect(button(host, 'Cancel bill')).toBeUndefined();
  });

  it('cancels an unpaid bill and shows it as cancelled', async () => {
    const host = await render(UNPAID);
    button(host, 'Cancel bill')?.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    api.cancel.mockReturnValue(of(CANCELLED));
    api.get.mockReturnValue(of(CANCELLED));
    const reason = document.body.querySelector('#cancel-bill-reason') as HTMLTextAreaElement;
    reason.value = 'Billed twice';
    reason.dispatchEvent(new Event('input'));
    document.body.querySelector<HTMLButtonElement>('button[form="cancel-bill-form"]')?.click();
    fixture.detectChanges();

    expect(api.cancel).toHaveBeenCalledWith('bill-1', 'Billed twice');
    expect(detail(host, 'Reason')).toBe('Billed twice');
  });

  it('needs bills:cancel, and a bill with nothing paid', async () => {
    permissions = ['bills:view', 'bills:manage'];
    expect(button(await render(UNPAID), 'Cancel bill')).toBeUndefined();

    fixture.destroy();
    TestBed.resetTestingModule();
    permissions = ['bills:view', 'bills:cancel'];
    expect(button(await render({ ...UNPAID, paidAmount: '500.00', balance: '8000.00' }), 'Cancel bill')).toBeUndefined();
  });
});
