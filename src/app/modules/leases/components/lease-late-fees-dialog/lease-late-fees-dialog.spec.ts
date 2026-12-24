import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import type { LeaseDetail, LeaseLateFees } from '../../../../core/models/lease.types';
import { ConfirmService } from '../../../../shared/ui/confirm/confirm.service';
import { LATE_FEE_LEGAL_COPY } from '../../../../shared/utils/late-fee.util';
import { LeasesService } from '../../services/leases.service';
import { LeaseLateFeesDialog } from './lease-late-fees-dialog';

describe('LeaseLateFeesDialog', () => {
  const leasesApi = { updateLateFees: vi.fn() };
  let fixture: ComponentFixture<LeaseLateFeesDialog>;
  let component: LeaseLateFeesDialog;

  const off: LeaseLateFees = {
    enabled: false,
    policy: null,
    lockedAt: null,
    defaultPolicy: { source: 'PROPERTY_DEFAULT', graceDays: 3, fee: { kind: 'FIXED', amount: '750.00' } },
  };

  const lease = {
    id: 'lease-1',
    terminatedAt: null,
    resident: { id: 'resident-1', firstName: 'Lauren', lastName: 'Tan' },
    unit: { id: 'unit-1', unitNo: '103', property: { id: 'prop-1', name: 'Brickstone' } },
  } as LeaseDetail;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LeaseLateFeesDialog],
      providers: [
        { provide: LeasesService, useValue: leasesApi },
        { provide: ConfirmService, useValue: { danger: vi.fn() } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(LeaseLateFeesDialog);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('lease', lease);
    fixture.componentRef.setInput('lateFees', off);
    fixture.componentRef.setInput('visible', true);
    fixture.detectChanges();
    await fixture.whenStable();
  });

  afterEach(() => {
    fixture.destroy();
    vi.clearAllMocks();
  });

  it('shows the default and the legal confirmation once turned on', async () => {
    component.form.controls.enabled.setValue(true);
    fixture.detectChanges();
    await fixture.whenStable();
    const text = document.body.textContent ?? '';

    expect(text).toContain('₱750.00 after 3 days · Property default');
    expect(text).toContain(LATE_FEE_LEGAL_COPY);
  });

  it('saves nothing until the confirmation is checked', () => {
    component.form.controls.enabled.setValue(true);
    component.onSubmit();

    expect(leasesApi.updateLateFees).not.toHaveBeenCalled();
    expect(component.errorMessage()).toBe('Check the confirmation to turn on late fees.');
  });

  it('locks the default once confirmed', () => {
    const saved: LeaseLateFees = { ...off, enabled: true, policy: off.defaultPolicy, lockedAt: '2026-12-03T00:00:00.000Z' };
    leasesApi.updateLateFees.mockReturnValue(of(saved));
    const emitted: LeaseLateFees[] = [];
    component.saved.subscribe((value) => emitted.push(value));

    component.form.controls.enabled.setValue(true);
    component.form.controls.confirmLegal.setValue(true);
    component.onSubmit();

    expect(leasesApi.updateLateFees).toHaveBeenCalledWith('lease-1', { enabled: true, policy: 'DEFAULT', confirmLegal: true });
    expect(emitted).toEqual([saved]);
    expect(component.visible()).toBe(false);
  });
});
