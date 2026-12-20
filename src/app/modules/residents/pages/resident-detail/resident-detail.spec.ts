import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import { NEVER, of } from 'rxjs';

import { AuthService } from '../../../../core/auth/auth.service';
import type { ResidentDetail, ResidentLeaseBillItem } from '../../../../core/models/resident.types';
import { ConfirmService } from '../../../../shared/ui/confirm/confirm.service';
import { ResidentsService } from '../../services/residents.service';
import { ResidentDetailPage } from './resident-detail';

function bill(overrides: Partial<ResidentLeaseBillItem>): ResidentLeaseBillItem {
  return {
    id: 'bill-1',
    type: 'ELECTRICITY',
    chargeName: null,
    amount: '16600.00',
    dueDate: '2099-01-01',
    status: 'UNPAID',
    paidAt: null,
    paidAmount: '0.00',
    ...overrides,
  };
}

const unit = { id: 'unit-1', unitNo: '103', property: { id: 'prop-1', name: 'Brickstone' } };

const RESIDENT = {
  id: 'resident-1',
  firstName: 'Lauren',
  lastName: 'Tan',
  email: null,
  contactNo: '09170000000',
  photoUrl: null,
  notes: null,
  createdAt: '2026-09-21T00:00:00.000Z',
  updatedAt: '2026-09-21T00:00:00.000Z',
  leases: [
    {
      id: 'lease-1',
      startDate: '2026-09-21',
      endDate: '2099-09-21',
      monthlyRent: '4500.00',
      dueDay: 1,
      terminatedAt: null,
      unit,
      bills: [
        bill({ id: 'partial', dueDate: '2099-05-01', paidAmount: '5300.00' }),
        bill({ id: 'unpaid', dueDate: '2099-04-01' }),
        bill({ id: 'overdue', dueDate: '2020-01-01' }),
      ],
    },
  ],
  ownerships: [
    {
      id: 'ownership-1',
      startDate: '2026-09-21',
      endDate: null,
      price: null,
      unit,
      bills: [
        bill({ id: 'owner-partial', dueDate: '2099-03-01', type: 'ASSOCIATION_DUES', paidAmount: '100.00' }),
        bill({ id: 'owner-paid', dueDate: '2099-02-01', type: 'ASSOCIATION_DUES', status: 'PAID', paidAmount: '16600.00' }),
      ],
    },
  ],
  documents: [],
  outstandingBalance: '0.00',
  unpaidBillCount: 0,
  nextDueDate: null,
  appAccountDeletedAt: null,
} as ResidentDetail;

describe('ResidentDetailPage billing history', { timeout: 15_000 }, () => {
  let fixture: ComponentFixture<ResidentDetailPage>;

  afterEach(() => fixture?.destroy());

  it('labels lease and ownership bills the way the Bills page does', async () => {
    const params = convertToParamMap({ id: 'resident-1' });
    await TestBed.configureTestingModule({
      imports: [ResidentDetailPage],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: params }, paramMap: of(params) } },
        { provide: ResidentsService, useValue: { get: () => of(RESIDENT), risk: () => NEVER, privacyConsents: () => NEVER } },
        { provide: AuthService, useValue: { can: () => false } },
        { provide: MessageService, useValue: { add: vi.fn() } },
        { provide: ConfirmService, useValue: { danger: vi.fn() } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(ResidentDetailPage);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const rows = [...(fixture.nativeElement as HTMLElement).querySelectorAll('tbody tr')].filter((row) =>
      /Electricity|Association/.test(row.textContent ?? ''),
    );
    expect(rows.map((row) => row.querySelector('app-status-badge')?.textContent?.trim())).toEqual([
      'Partial',
      'Unpaid',
      'Partial',
      'Paid',
      'Overdue',
    ]);
  });
});
