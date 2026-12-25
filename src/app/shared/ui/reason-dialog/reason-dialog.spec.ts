import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ConfirmService } from '../confirm/confirm.service';
import { ReasonDialog } from './reason-dialog';

describe('ReasonDialog', () => {
  let fixture: ComponentFixture<ReasonDialog>;
  let dialog: ReasonDialog;
  let reasons: string[];
  const discard = vi.fn();

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ReasonDialog],
      providers: [{ provide: ConfirmService, useValue: { danger: discard } }],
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

  it('confirms with a red button', () => {
    expect(document.body.querySelector('button[type="submit"]')?.classList).toContain('bg-destructive');
  });

  it('names itself when closing would lose a typed reason', () => {
    dialog.form.controls.reason.setValue('Recorded on the');
    dialog.form.markAsDirty();
    fixture.detectChanges();
    document.body.querySelector<HTMLButtonElement>('button[aria-label="Close"]')?.click();

    expect(discard).toHaveBeenCalledWith(
      expect.objectContaining({
        header: 'Discard changes?',
        message: 'You have unsaved edits in “Void payment”. Closing will throw them away.',
        acceptLabel: 'Discard changes',
      }),
    );
  });

  it('passes a trimmed reason on and closes', () => {
    confirm('  Recorded on the wrong bill ');

    expect(reasons).toEqual(['Recorded on the wrong bill']);
    expect(dialog.visible()).toBe(false);
  });
});
