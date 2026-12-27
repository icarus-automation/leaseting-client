import { Component, input, model } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { type Observable, Subject, of, throwError } from 'rxjs';

import type { ParkingPass, ParkingPassListItem, ParkingPassPayment } from '../../../../core/models/parking-pass.types';
import { FormDialog } from '../../../../shared/ui/form-dialog/form-dialog';
import { ParkingPassesService } from '../../services/parking-passes.service';
import { RefundPassDialog } from './refund-pass-dialog';

@Component({ selector: 'app-form-dialog', template: '<ng-content /><ng-content select="[dialog-footer]" />' })
class FormDialogStub {
  readonly visible = model(false);
  readonly heading = input('');
  readonly subheading = input<string | null>(null);
  readonly dirty = input(false);
}

const ROW = { id: 'pass-1', plateDisplay: 'ABC 123', holderName: 'Ada Santos' } as ParkingPassListItem;

const payment = (id: string, overrides: Partial<ParkingPassPayment> = {}) =>
  ({
    id,
    amount: '1500.00',
    refundedAmount: '0.00',
    periodStart: '2026-11-11',
    periodEnd: '2026-12-10',
    billId: null,
    ...overrides,
  }) as ParkingPassPayment;

const history = (...payments: ParkingPassPayment[]) => ({ id: 'pass-1', payments }) as ParkingPass;

describe('RefundPassDialog payment history', () => {
  const passes = { get: vi.fn<(id: string) => Observable<ParkingPass>>(), refund: vi.fn() };
  let fixture: ComponentFixture<RefundPassDialog>;
  let dialog: RefundPassDialog;

  const labels = () => dialog.paymentOptions().map((option) => option.label);
  const submitButton = () => (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('button[type="submit"]')!;

  async function show(visible: boolean): Promise<void> {
    fixture.componentRef.setInput('visible', visible);
    await fixture.whenStable();
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RefundPassDialog],
      providers: [{ provide: ParkingPassesService, useValue: passes }],
    })
      .overrideComponent(RefundPassDialog, { remove: { imports: [FormDialog] }, add: { imports: [FormDialogStub] } })
      .compileComponents();
    fixture = TestBed.createComponent(RefundPassDialog);
    dialog = fixture.componentInstance;
    fixture.componentRef.setInput('pass', ROW);
    await show(false);
  });

  afterEach(() => {
    fixture.destroy();
    vi.clearAllMocks();
  });

  it('loads the payments only when it opens, and picks the first one that can be refunded', async () => {
    expect(passes.get).not.toHaveBeenCalled();
    passes.get.mockReturnValue(
      of(
        history(
          payment('spent', { refundedAmount: '1500.00' }),
          payment('billed', { billId: 'bill-1' }),
          payment('cash', { refundedAmount: '500.00' }),
        ),
      ),
    );
    await show(true);

    expect(passes.get).toHaveBeenCalledExactlyOnceWith('pass-1');
    expect(labels()).toEqual([
      'Nov 11, 2026 to Dec 10, 2026 · paid through a bill',
      'Nov 11, 2026 to Dec 10, 2026 · ₱1,000.00 left',
    ]);
    expect(dialog.form.controls.paymentId.value).toBe('cash');
  });

  it('waits for the payments before it can refund', async () => {
    const answer = new Subject<ParkingPass>();
    passes.get.mockReturnValue(answer);
    await show(true);
    expect(submitButton().disabled).toBe(true);

    answer.next(history(payment('cash')));
    await show(true);
    expect(submitButton().disabled).toBe(false);
  });

  it('says when the payments could not load, and tries again', async () => {
    passes.get.mockReturnValueOnce(throwError(() => new Error('offline'))).mockReturnValueOnce(of(history(payment('cash'))));
    await show(true);
    expect(dialog.historyError()).toBe('Could not load the payments on this pass.');
    expect(submitButton().disabled).toBe(true);

    dialog.loadHistory();
    expect(dialog.historyError()).toBeNull();
    expect(labels()).toHaveLength(1);
  });

  it('reads the payments again each time it opens', async () => {
    passes.get.mockReturnValue(of(history(payment('cash'))));
    await show(true);
    await show(false);
    await show(true);

    expect(passes.get).toHaveBeenCalledTimes(2);
  });
});
