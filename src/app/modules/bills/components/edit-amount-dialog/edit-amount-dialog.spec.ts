import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NEVER, of, throwError } from 'rxjs';

import type { BillDetail } from '../../../../core/models/bill.types';
import { ConfirmService } from '../../../../shared/ui/confirm/confirm.service';
import { BillsService } from '../../services/bills.service';
import { EditAmountDialog } from './edit-amount-dialog';

const BILL = {
  id: 'bill-1',
  label: 'Rent',
  amount: '100.00',
  paidAmount: '60.00',
  balance: '40.00',
  status: 'UNPAID',
} as BillDetail;

describe('EditAmountDialog', () => {
  const bills = { updateAmount: vi.fn() };
  let fixture: ComponentFixture<EditAmountDialog>;
  let dialog: EditAmountDialog;
  let saves: number;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [EditAmountDialog],
      providers: [
        { provide: BillsService, useValue: bills },
        { provide: ConfirmService, useValue: { danger: vi.fn() } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(EditAmountDialog);
    dialog = fixture.componentInstance;
    saves = 0;
    dialog.saved.subscribe(() => (saves += 1));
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

  const error = () => document.body.querySelector('#edit-amount-error');
  const input = () => document.body.querySelector('#edit-amount') as HTMLInputElement;

  function save(amount: number | null): void {
    dialog.form.controls.amount.setValue(amount);
    dialog.submit();
    fixture.detectChanges();
  }

  it("shows the API's reason on the amount field, and stays open, below what has been paid", () => {
    bills.updateAmount.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 409,
            error: { statusCode: 409, message: 'Amount cannot be below the 60.00 already paid on this bill.' },
          }),
      ),
    );

    save(50);

    expect(bills.updateAmount).toHaveBeenCalledWith('bill-1', 50);
    expect(error()?.textContent).toBe('Amount cannot be below the 60.00 already paid on this bill.');
    expect(input().getAttribute('aria-invalid')).toBe('true');
    expect(input().getAttribute('aria-describedby')).toContain('edit-amount-error');
    expect(dialog.visible()).toBe(true);
    expect(saves).toBe(0);

    dialog.form.controls.amount.setValue(70);
    fixture.detectChanges();
    expect(error()).toBeNull();
  });

  it('saves the amount and closes', () => {
    bills.updateAmount.mockReturnValue(of({ ...BILL, amount: '80.00' }));

    save(80);

    expect(dialog.visible()).toBe(false);
    expect(saves).toBe(1);
  });

  it('starts from the billed amount, and closes without a call when it is unchanged', () => {
    expect(dialog.form.controls.amount.value).toBe(100);

    save(100);

    expect(bills.updateAmount).not.toHaveBeenCalled();
    expect(dialog.visible()).toBe(false);
  });

  it('wants an amount before it calls the API', () => {
    save(null);
    expect(error()?.textContent).toBe('Enter an amount.');
    save(0);
    expect(error()?.textContent).toBe('Amount must be at least ₱0.01.');

    expect(bills.updateAmount).not.toHaveBeenCalled();
  });

  it('saves once while the request is on its way', () => {
    bills.updateAmount.mockReturnValue(NEVER);

    save(80);
    dialog.submit();

    expect(bills.updateAmount).toHaveBeenCalledTimes(1);
  });
});
