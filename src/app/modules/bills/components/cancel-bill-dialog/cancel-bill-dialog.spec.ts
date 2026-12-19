import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MessageService } from 'primeng/api';
import { NEVER, of, throwError } from 'rxjs';

import type { BillListItem } from '../../../../core/models/bill.types';
import { ConfirmService } from '../../../../shared/ui/confirm/confirm.service';
import { BillsService } from '../../services/bills.service';
import { CancelBillDialog } from './cancel-bill-dialog';

const BILL = {
  id: 'bill-1',
  type: 'RENT',
  label: 'Rent',
  amount: '8500.00',
  paidAmount: '0.00',
  dueDate: '2026-09-01T00:00:00.000Z',
  status: 'UNPAID',
  lease: {
    id: 'lease-1',
    resident: { id: 't-1', firstName: 'Ana', lastName: 'Cruz' },
    unit: { id: 'u-1', unitNo: '4A', property: { id: 'p-1', name: 'Mabini' } },
  },
} as BillListItem;

describe('CancelBillDialog', () => {
  const bills = { cancel: vi.fn() };
  const toast = { add: vi.fn() };
  let fixture: ComponentFixture<CancelBillDialog>;
  let dialog: CancelBillDialog;
  let cancellations: number;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CancelBillDialog],
      providers: [
        { provide: BillsService, useValue: bills },
        { provide: MessageService, useValue: toast },
        { provide: ConfirmService, useValue: { danger: vi.fn() } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(CancelBillDialog);
    dialog = fixture.componentInstance;
    cancellations = 0;
    dialog.cancelled.subscribe(() => (cancellations += 1));
    fixture.componentRef.setInput('bill', BILL);
    fixture.componentRef.setInput('visible', true);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
    vi.resetAllMocks();
  });

  const field = () => document.body.querySelector('#cancel-bill-reason') as HTMLTextAreaElement;
  const error = () => document.body.querySelector('#cancel-bill-reason-error');

  function submit(reason: string): void {
    field().value = reason;
    field().dispatchEvent(new Event('input'));
    document.body.querySelector<HTMLButtonElement>('button[type="submit"]')?.click();
    fixture.detectChanges();
  }

  it('names the bill and says it stays on record', () => {
    const text = document.body.textContent ?? '';

    expect(text).toContain('Rent of ₱8,500.00 for Ana Cruz, Unit 4A, due Sep 1, 2026.');
    expect(text).toContain('stays on record as Cancelled');
    expect(text).toContain('Keep bill');
    expect(text).not.toContain('cannot be undone');
  });

  it.each(['', '   ', '\n'])('cancels nothing with a blank reason (%j)', (reason) => {
    submit(reason);

    expect(bills.cancel).not.toHaveBeenCalled();
    expect(error()?.textContent).toBe('Give a reason for cancelling this bill.');
    expect(field().getAttribute('aria-invalid')).toBe('true');
  });

  it('takes a reason up to the 500 characters the API takes', () => {
    bills.cancel.mockReturnValue(of(BILL));
    expect(field().getAttribute('maxlength')).toBe('500');

    submit('a'.repeat(501));
    expect(bills.cancel).not.toHaveBeenCalled();
    expect(error()?.textContent).toBe('Keep the reason to 500 characters.');

    submit('a'.repeat(500));
    expect(bills.cancel).toHaveBeenCalledTimes(1);
  });

  it('cancels with the trimmed reason, closes, and tells the page', () => {
    bills.cancel.mockReturnValue(of(BILL));

    submit(' Billed twice ');

    expect(bills.cancel).toHaveBeenCalledWith('bill-1', 'Billed twice');
    expect(dialog.visible()).toBe(false);
    expect(toast.add).toHaveBeenCalledWith({ severity: 'success', summary: 'Bill cancelled' });
    expect(cancellations).toBe(1);
  });

  it("shows the API's refusal and keeps the reason", () => {
    const message = 'A Residence Care proof for this bill is awaiting review. Approve or reject it first.';
    bills.cancel.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 409, error: { statusCode: 409, message } })),
    );

    submit('Billed twice');

    expect(error()?.textContent).toBe(message);
    expect(field().value).toBe('Billed twice');
    expect(dialog.visible()).toBe(true);
    expect(cancellations).toBe(0);
  });

  it('cancels once while the request is on its way', () => {
    bills.cancel.mockReturnValue(NEVER);

    submit('Billed twice');
    dialog.submit();

    expect(bills.cancel).toHaveBeenCalledTimes(1);
  });

  it('starts blank when it opens for another bill', async () => {
    submit('   ');
    fixture.componentRef.setInput('visible', false);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.componentRef.setInput('bill', { ...BILL, id: 'bill-2' });
    fixture.componentRef.setInput('visible', true);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(dialog.form.controls.reason.value).toBe('');
    expect(error()).toBeNull();
  });
});
