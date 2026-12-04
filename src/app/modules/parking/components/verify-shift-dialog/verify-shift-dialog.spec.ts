import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import type { ParkingOverviewShift } from '../../../../core/models/parking-overview.types';
import { ConfirmService } from '../../../../shared/ui/confirm/confirm.service';
import { ParkingOverviewService } from '../../services/parking-overview.service';
import { VerifyShiftDialog } from './verify-shift-dialog';

const SHIFT: ParkingOverviewShift = {
  id: 'shift-1',
  status: 'DECLARED',
  openedAt: '2026-12-04T00:00:00Z',
  declaredAt: '2026-12-04T08:00:00Z',
  confirmedAt: null,
  expectedCash: '850.00',
  declaredCash: '850.00',
  variance: '0.00',
  note: null,
  receivedCash: null,
  receivedVariance: null,
  verifyNote: null,
  nonCashTotal: '250.00',
  nonCash: [{ destinationId: 'gcash', destinationName: 'GCash 0917', exits: 2, amount: '250.00' }],
  terminalId: 'term-1',
  terminalName: 'Basement Gate',
  propertyId: 'prop-1',
  propertyName: 'Brickstone',
  attendantId: 'user-guard',
  attendantName: 'Ana Reyes',
  confirmedById: null,
  confirmedByName: null,
};

describe('VerifyShiftDialog', () => {
  const overview = { verifyShift: vi.fn() };
  let fixture: ComponentFixture<VerifyShiftDialog>;
  let dialog: VerifyShiftDialog;
  let verified: ParkingOverviewShift[];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [VerifyShiftDialog],
      providers: [
        { provide: ParkingOverviewService, useValue: overview },
        { provide: ConfirmService, useValue: { danger: vi.fn() } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(VerifyShiftDialog);
    dialog = fixture.componentInstance;
    verified = [];
    dialog.verified.subscribe((shift) => verified.push(shift));
    fixture.componentRef.setInput('shift', SHIFT);
    fixture.componentRef.setInput('visible', true);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
    vi.resetAllMocks();
  });

  const variance = () => document.body.querySelector('#verify-variance')?.textContent ?? '';
  const dialogText = () => document.body.textContent ?? '';

  it('starts the count at the declared amount, balanced', () => {
    expect(dialog.form.controls.receivedCash.value).toBe(850);
    expect(variance()).toContain('Balanced');
  });

  it('lists non-cash apart, as not in the drawer', () => {
    expect(dialogText()).toContain('Non-cash, not in the drawer');
    expect(dialogText()).toContain('GCash 0917 · 2 exits');
  });

  it('shows 800 against 850 declared as 50 short, and sends the count without a note', () => {
    overview.verifyShift.mockReturnValue(of({ ...SHIFT, status: 'CONFIRMED', receivedCash: '800.00', receivedVariance: '-50.00' }));

    dialog.form.controls.receivedCash.setValue(800);
    fixture.detectChanges();
    expect(variance()).toContain('Short 50.00');

    dialog.submit();
    fixture.detectChanges();

    expect(overview.verifyShift).toHaveBeenCalledWith('shift-1', { receivedCash: 800 });
    expect(verified.map((shift) => shift.receivedVariance)).toEqual(['-50.00']);
    expect(dialog.visible()).toBe(false);
  });

  it('sends a note only when one is written, trimmed', () => {
    overview.verifyShift.mockReturnValue(of({ ...SHIFT, status: 'CONFIRMED' }));

    dialog.form.controls.note.setValue('  Recounted with the attendant ');
    dialog.submit();

    expect(overview.verifyShift).toHaveBeenCalledWith('shift-1', { receivedCash: 850, note: 'Recounted with the attendant' });
  });

  it('needs a count', () => {
    dialog.form.controls.receivedCash.setValue(null);
    dialog.submit();
    fixture.detectChanges();

    expect(overview.verifyShift).not.toHaveBeenCalled();
    expect(document.body.querySelector('#verify-received-error')?.textContent).toBe('Enter the cash you counted.');
  });

  it("keeps the dialog open with the API's reason when the shift was already verified", () => {
    overview.verifyShift.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 409,
            error: { statusCode: 409, message: 'This shift was already verified. A verified shift is final.' },
          }),
      ),
    );

    dialog.submit();
    fixture.detectChanges();

    expect(document.body.querySelector('#verify-received-error')?.textContent).toBe(
      'This shift was already verified. A verified shift is final.',
    );
    expect(dialog.visible()).toBe(true);
    expect(verified).toEqual([]);
  });
});
