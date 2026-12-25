import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MessageService } from 'primeng/api';
import { NEVER, of, throwError } from 'rxjs';

import { AuthService } from '../../../../core/auth/auth.service';
import { KitService } from '../../../../core/kit/kit.service';
import type { BillListItem, PaymentResponse } from '../../../../core/models/bill.types';
import { ConfirmService } from '../../../../shared/ui/confirm/confirm.service';
import { parseApiDate } from '../../../../shared/utils/date.util';
import { PaymentDestinationsService } from '../../../settings/services/payment-destinations.service';
import { BillsService } from '../../services/bills.service';
import { PaymentWorkspace } from './payment-workspace';

const BILL: BillListItem = {
  id: 'bill-1',
  type: 'RENT',
  amount: '5000.00',
  dueDate: '2026-12-02',
  status: 'UNPAID',
  paidAt: null,
  notes: null,
  leaseId: 'lease-1',
  createdAt: '',
  updatedAt: '',
  utilityDetail: null,
  chargeName: null,
  label: 'Rent',
  paidAmount: '0.00',
  balance: '5000.00',
  lease: {
    id: 'lease-1',
    resident: { id: 'resident-1', firstName: 'Ana', lastName: 'Reyes' },
    unit: { id: 'unit-1', unitNo: '106', property: { id: 'prop-1', name: 'Brickstone' } },
  },
};

/** 00:30 on Dec 2 in Manila, still Dec 1 in UTC. */
const NOW = new Date('2026-12-01T16:30:00.000Z');

function pendingProofRefusal(): HttpErrorResponse {
  return new HttpErrorResponse({
    status: 409,
    error: {
      statusCode: 409,
      message: 'A Residence Care proof for this bill is still awaiting review. Confirm to record this payment anyway.',
      error: 'ConflictException',
      pendingProof: { id: 'sub-1', amount: '1500.00', paidOn: '2026-12-01' },
    },
  });
}

describe('PaymentWorkspace', () => {
  const bills = { get: vi.fn(), recordPayment: vi.fn(), voidPayment: vi.fn() };
  const confirm = { danger: vi.fn(), proceed: vi.fn() };
  const kit = { celebrate: vi.fn(), load: vi.fn() };
  let fixture: ComponentFixture<PaymentWorkspace>;
  let workspace: PaymentWorkspace;

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: NOW });
    bills.get.mockReturnValue(of({ ...BILL, payments: [] }));
    bills.recordPayment.mockReturnValue(of({ id: 'pay-1' } as PaymentResponse));
    kit.celebrate.mockClear();
    kit.load.mockClear();

    await TestBed.configureTestingModule({
      imports: [PaymentWorkspace],
      providers: [
        MessageService,
        { provide: ConfirmService, useValue: confirm },
        { provide: AuthService, useValue: { can: () => true } },
        { provide: PaymentDestinationsService, useValue: { list: () => of([]) } },
        { provide: BillsService, useValue: bills },
        { provide: KitService, useValue: kit },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(PaymentWorkspace);
    workspace = fixture.componentInstance;
    fixture.componentRef.setInput('target', { billId: BILL.id, seed: BILL });
    fixture.detectChanges();
    await fixture.whenStable();
    workspace.form.controls.payment.controls.method.setValue('CASH');
    workspace.form.patchValue({ amount: 2000, notes: 'Paid at the office' });
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
    vi.useRealTimers();
    vi.resetAllMocks();
  });

  const text = () => (fixture.nativeElement.textContent as string).replace(/\s+/g, ' ');
  const submitButton = () => fixture.nativeElement.querySelector('button[type="submit"]') as HTMLButtonElement;
  const dateInput = () => fixture.nativeElement.querySelector('#payment-date') as HTMLInputElement;
  const keyOf = (call: number) => bills.recordPayment.mock.calls[call][3] as string;

  function submit(): void {
    workspace.onSubmit();
    fixture.detectChanges();
  }

  describe('a proof waiting for review', () => {
    beforeEach(() => {
      bills.recordPayment.mockReturnValueOnce(throwError(pendingProofRefusal));
    });

    it("asks first, with the proof's amount and the date it was paid on", () => {
      submit();

      expect(confirm.proceed).toHaveBeenCalledTimes(1);
      const options = confirm.proceed.mock.calls[0][0];
      expect(options.header).toBe('Record payment anyway?');
      expect(options.message).toContain('₱1,500.00, paid on Dec 1, 2026');
      expect(options.acceptLabel).toBe('Record anyway');
    });

    it('leaves everything unchanged on Cancel: one request, the form as typed, no error', () => {
      const before = workspace.form.getRawValue();
      submit();

      expect(bills.recordPayment).toHaveBeenCalledTimes(1);
      expect(workspace.form.getRawValue()).toEqual(before);
      expect(workspace.saving()).toBe(false);
      expect(workspace.errorMessage()).toBeNull();
      expect(submitButton().disabled).toBe(false);
    });

    it('sends the same payment again with the confirm flag on Record anyway', () => {
      const changed = vi.fn();
      workspace.changed.subscribe(changed);
      submit();

      confirm.proceed.mock.calls[0][0].onAccept();
      fixture.detectChanges();

      const [first, second] = bills.recordPayment.mock.calls;
      expect(first[1].confirmPendingProof).toBeUndefined();
      expect(second[0]).toBe('bill-1');
      expect(second[1]).toEqual({ ...first[1], confirmPendingProof: true });
      expect(keyOf(1)).toBe(keyOf(0));
      expect(changed).toHaveBeenCalledTimes(1);
    });
  });

  it('names the payment being voided, and voids with a red button', async () => {
    workspace.openVoid({
      id: 'pay-1',
      amount: '2000.00',
      paidOn: '2026-11-28T00:00:00.000Z',
      isVoided: false,
    } as PaymentResponse);
    fixture.detectChanges();
    await fixture.whenStable();

    const dialog = document.querySelector('.app-form-dialog') as HTMLElement;
    expect(dialog.textContent).toContain('₱2,000.00 paid on Nov 28, 2026.');
    const submitVoid = dialog.querySelector('button[type="submit"]') as HTMLButtonElement;
    expect(submitVoid.textContent?.trim()).toBe('Void payment');
    expect(submitVoid.classList).toContain('bg-destructive');
  });

  it('shows any other refusal in the form, without asking', () => {
    bills.recordPayment.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 409, error: { statusCode: 409, message: 'Bill is already paid' } })),
    );

    submit();

    expect(confirm.proceed).not.toHaveBeenCalled();
    expect(text()).toContain('Bill is already paid');
  });

  describe('the date received', () => {
    it('starts on, and stops at, today in Manila', () => {
      expect(workspace.form.controls.paidOn.value).toEqual(parseApiDate('2026-12-02'));
      expect(workspace.maxPaidOn()).toEqual(parseApiDate('2026-12-02'));
    });

    it('reads like the rest of the app, while the API still gets yyyy-MM-dd', () => {
      expect(dateInput().value).toBe('Dec 2, 2026');

      submit();

      expect(bills.recordPayment.mock.calls[0][1].paidOn).toBe('2026-12-02');
    });

    it('refuses a later day without calling the API', () => {
      workspace.form.controls.paidOn.setValue(parseApiDate('2026-12-03'));

      submit();

      expect(text()).toContain("The date can't be after today.");
      expect(bills.recordPayment).not.toHaveBeenCalled();
    });

    it('refuses a later day typed into the field, rather than keeping the old one', () => {
      const field = dateInput();
      field.dispatchEvent(new KeyboardEvent('keydown', { key: '1' }));
      field.value = 'Jan 1, 2099';
      field.dispatchEvent(new Event('input'));

      submit();

      expect(text()).toContain("The date can't be after today.");
      expect(bills.recordPayment).not.toHaveBeenCalled();
    });

    it('refuses text that is not a day', () => {
      const field = dateInput();
      field.dispatchEvent(new KeyboardEvent('keydown', { key: '1' }));
      field.value = 'yesterday';
      field.dispatchEvent(new Event('input'));

      submit();

      expect(text()).toContain('Enter a date like Dec 20, 2026.');
      expect(bills.recordPayment).not.toHaveBeenCalled();
    });

    it('takes today and earlier days', () => {
      workspace.form.controls.paidOn.setValue(parseApiDate('2026-11-28'));

      submit();

      expect(bills.recordPayment.mock.calls[0][1].paidOn).toBe('2026-11-28');
    });
  });

  it('turns the submit button off, and ignores a second submit, while the payment is being recorded', () => {
    bills.recordPayment.mockReturnValue(NEVER);

    submit();
    expect(submitButton().disabled).toBe(true);
    submit();

    expect(bills.recordPayment).toHaveBeenCalledTimes(1);
  });

  describe('the idempotency key', () => {
    const failure = () => new HttpErrorResponse({ status: 0, error: new ProgressEvent('error') });

    it('stays the same when the same payment is retried, and changes with the payment', () => {
      bills.recordPayment.mockReturnValue(throwError(failure));

      submit();
      submit();
      expect(keyOf(1)).toBe(keyOf(0));

      workspace.form.patchValue({ amount: 2500 });
      submit();
      expect(keyOf(2)).not.toBe(keyOf(0));
    });

    it('is new for the next payment, even one just like the last', () => {
      submit();
      workspace.form.patchValue({ amount: 2000, notes: 'Paid at the office' });
      submit();

      expect(bills.recordPayment.mock.calls[1][1]).toEqual(bills.recordPayment.mock.calls[0][1]);
      expect(keyOf(1)).not.toBe(keyOf(0));
    });
  });

  describe('Kit', () => {
    it('celebrates a recorded payment, then checks how things stand', () => {
      submit();

      expect(kit.celebrate).toHaveBeenCalledTimes(1);
      expect(kit.load).toHaveBeenCalledTimes(1);
    });

    it('does not celebrate a payment the API refused', () => {
      bills.recordPayment.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 400 })));
      submit();

      expect(kit.celebrate).not.toHaveBeenCalled();
      expect(kit.load).not.toHaveBeenCalled();
    });

    it('checks again after a void, without celebrating it', () => {
      bills.voidPayment.mockReturnValue(of(undefined));
      workspace.voidTarget.set({ id: 'pay-1', amount: '2000.00', paidOn: '2026-11-28' } as PaymentResponse);
      workspace.onVoidConfirmed('Entered twice');

      expect(bills.voidPayment).toHaveBeenCalledWith('pay-1', 'Entered twice');
      expect(kit.load).toHaveBeenCalledTimes(1);
      expect(kit.celebrate).not.toHaveBeenCalled();
    });
  });
});
