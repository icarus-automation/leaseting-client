import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import { type Observable, of, throwError } from 'rxjs';

import { AuthService } from '../../../../core/auth/auth.service';
import type { DelinquencyReport, DelinquencyResident, ReminderEntry } from '../../../../core/models/report.types';
import { ConfirmService } from '../../../../shared/ui/confirm/confirm.service';
import { BillsService } from '../../../bills/services/bills.service';
import { ReportFiltersService } from '../../services/report-filters.service';
import { ReportsService } from '../../services/reports.service';
import { Delinquency } from './delinquency';

const REMINDER: ReminderEntry = {
  id: 'log-1',
  sentAt: '2026-12-10',
  stage: 'DUE',
  stageLabel: 'On due date',
  status: 'SENT',
  origin: 'SCHEDULED',
  billId: 'b-1',
  billLabel: 'Rent, December 2026',
};

const resident = (id: string, overrides: Partial<DelinquencyResident> = {}): DelinquencyResident => ({
  residentId: id,
  residentName: `Tenant ${id}`,
  contactNo: '09170000000',
  units: ['4B'],
  tier: 'watch',
  billsConsidered: 3,
  lateCount: 2,
  onTimeCount: 1,
  avgDaysLate: 4,
  maxDaysLate: 6,
  openOverdueCount: 0,
  openOverdueAmount: '0.00',
  oldestDaysOverdue: 0,
  chaseBillId: null,
  reminderCount: 1,
  reminders: [],
  remindersSent: 1,
  lastReminderAt: '2026-12-10',
  lastReminderStage: 'On due date',
  ...overrides,
});

const REPORT: DelinquencyReport = {
  asOf: '2026-12-27',
  windowFrom: '2025-12-27',
  months: 12,
  residents: [resident('a'), resident('b', { reminderCount: 0, remindersSent: 0, lastReminderAt: null })],
  effectiveness: [],
  effectivenessWindowDays: 7,
  totals: { residentCount: 2, chronicCount: 0, criticalCount: 0, openOverdue: '0.00', remindersSent: 1 },
  smsEnabled: false,
};

describe('Delinquency reminder history', () => {
  const reports = {
    delinquencySummary: vi.fn(() => of(REPORT)),
    delinquencyOfTenant: vi.fn<(query: unknown, id: string) => Observable<DelinquencyResident | null>>(),
  };
  let fixture: ComponentFixture<Delinquency>;
  let root: HTMLElement;

  const text = () => root.textContent ?? '';
  const toggle = async (id: string) => {
    root.querySelector<HTMLButtonElement>(`button[aria-label$="the chase history for Tenant ${id}"]`)!.click();
    await fixture.whenStable();
    fixture.detectChanges();
  };

  beforeEach(async () => {
    reports.delinquencyOfTenant.mockImplementation((_, id) => of(resident(id, { reminders: [REMINDER] })));
    await TestBed.configureTestingModule({
      imports: [Delinquency],
      providers: [
        provideRouter([]),
        MessageService,
        { provide: ReportsService, useValue: reports },
        { provide: BillsService, useValue: {} },
        { provide: ConfirmService, useValue: {} },
        { provide: AuthService, useValue: { can: () => true } },
        {
          provide: ReportFiltersService,
          useValue: { propertyOptions: signal([]), ensureProperties: vi.fn(), labelFor: () => 'All properties' },
        },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(Delinquency);
    root = fixture.nativeElement;
    await fixture.whenStable();
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
    vi.clearAllMocks();
  });

  it('loads a tenant’s reminders once, the first time their history is opened', async () => {
    expect(text()).toContain('1 delivered');
    expect(text()).not.toContain('Rent, December 2026');

    await toggle('a');
    expect(text()).toContain('Rent, December 2026');
    await toggle('a');
    await toggle('a');
    expect(text()).toContain('Rent, December 2026');
    expect(reports.delinquencyOfTenant).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ months: 12 }), 'a');
  });

  it('asks for nothing when the tenant was never sent a reminder', async () => {
    await toggle('b');

    expect(text()).toContain('Nothing has been sent to Tenant b yet');
    expect(reports.delinquencyOfTenant).not.toHaveBeenCalled();
  });

  it('never says nothing was sent when the reminders could not load', async () => {
    reports.delinquencyOfTenant.mockReturnValueOnce(throwError(() => new Error('offline')));
    await toggle('a');

    expect(text()).toContain('Could not load the reminders sent to this tenant.');
    expect(text()).not.toContain('Nothing has been sent');
  });

  it('runs the report again when the tenant is no longer on it', async () => {
    reports.delinquencyOfTenant.mockReturnValueOnce(of(null));
    await toggle('a');

    expect(reports.delinquencySummary).toHaveBeenCalledTimes(2);
  });
});
