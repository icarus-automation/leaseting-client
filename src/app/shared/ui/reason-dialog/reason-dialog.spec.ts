import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ConfirmService } from '../confirm/confirm.service';
import { ReasonDialog } from './reason-dialog';

describe('ReasonDialog', () => {
  let fixture: ComponentFixture<ReasonDialog>;
  let dialog: ReasonDialog;
  let reasons: string[];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ReasonDialog],
      providers: [{ provide: ConfirmService, useValue: { danger: vi.fn() } }],
    }).compileComponents();
    fixture = TestBed.createComponent(ReasonDialog);
    dialog = fixture.componentInstance;
    reasons = [];
    dialog.confirmed.subscribe((reason) => reasons.push(reason));
    fixture.componentRef.setInput('heading', 'Void payment');
    fixture.componentRef.setInput('visible', true);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  });

  afterEach(() => fixture.destroy());

  function confirm(reason: string): void {
    dialog.form.controls.reason.setValue(reason);
    dialog.onSubmit();
    fixture.detectChanges();
  }

  it.each(['', '   ', '\n'])('blocks a blank reason (%j) and says it is required', (reason) => {
    confirm(reason);

    expect(reasons).toEqual([]);
    expect(dialog.visible()).toBe(true);
    expect(document.body.querySelector('#reason-error')?.textContent).toBe('This field is required.');
    expect(document.body.querySelector('#reason-text')?.getAttribute('aria-invalid')).toBe('true');
  });

  it('passes a trimmed reason on and closes', () => {
    confirm('  Recorded on the wrong bill ');

    expect(reasons).toEqual(['Recorded on the wrong bill']);
    expect(dialog.visible()).toBe(false);
  });
});
