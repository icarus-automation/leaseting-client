import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ConfirmationService } from 'primeng/api';
import { ConfirmDialog } from 'primeng/confirmdialog';

import { ConfirmService } from './confirm.service';

@Component({ imports: [ConfirmDialog], template: '<p-confirmdialog />' })
class Host {}

function open(run: (confirm: ConfirmService) => void): HTMLElement {
  const fixture = TestBed.createComponent(Host);
  fixture.detectChanges();
  run(TestBed.inject(ConfirmService));
  fixture.detectChanges();
  const dialog = document.querySelector<HTMLElement>('.p-confirmdialog');
  expect(dialog).not.toBeNull();
  return dialog as HTMLElement;
}

describe('ConfirmService', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Host],
      providers: [ConfirmationService],
    }).compileComponents();
  });

  it('renders the heading, message, and both buttons', () => {
    const dialog = open((confirm) =>
      confirm.danger({
        header: 'Delete floor?',
        message: 'Delete floor 3?',
        acceptLabel: 'Delete floor',
        onAccept: () => undefined,
      }),
    );

    expect(dialog.querySelector('.p-dialog-title')?.textContent).toContain('Delete floor?');
    expect(dialog.querySelector('.p-confirmdialog-message')?.textContent).toContain('Delete floor 3?');
    expect(dialog.querySelector('.p-confirmdialog-accept-button')?.textContent).toContain('Delete floor');
    expect(dialog.querySelector('.p-confirmdialog-reject-button')?.textContent).toContain('Cancel');
  });

  /*
   * PrimeNG's icon slot is empty here: the primeicons font is never loaded.
   */
  it('never renders the empty icon slot that knocked messages out of line', () => {
    const dialog = open((confirm) =>
      confirm.danger({
        header: 'Archive tenant?',
        message: 'Archive Lauren Tan?',
        acceptLabel: 'Archive tenant',
        onAccept: () => undefined,
      }),
    );

    expect(dialog.querySelector('.p-confirmdialog-icon')).toBeNull();
  });

  it.each([
    { kind: 'danger', focused: 'Cancel', red: true },
    { kind: 'proceed', focused: 'Archive tenant', red: false },
  ] as const)('$kind opens focused on $focused, with a red action: $red', async ({ kind, focused, red }) => {
    const dialog = open((confirm) =>
      confirm[kind]({
        header: 'Archive tenant?',
        message: 'Archive Lauren Tan?',
        acceptLabel: 'Archive tenant',
        onAccept: () => undefined,
      }),
    );

    await vi.waitFor(() => expect(document.activeElement?.textContent?.trim()).toBe(focused));
    expect(dialog.querySelector('.p-confirmdialog-accept-button')?.classList.contains('p-button-danger')).toBe(red);
  });

  it('runs the accept handler when the accept button is clicked', () => {
    let accepted = false;
    const dialog = open((confirm) =>
      confirm.proceed({
        header: 'Send payment reminder?',
        message: 'Text Ana Cruz about their oldest unpaid bill?',
        acceptLabel: 'Send now',
        rejectLabel: 'Not now',
        onAccept: () => {
          accepted = true;
        },
      }),
    );

    expect(dialog.querySelector('.p-confirmdialog-reject-button')?.textContent).toContain('Not now');
    dialog.querySelector<HTMLButtonElement>('.p-confirmdialog-accept-button')?.click();
    expect(accepted).toBe(true);
  });
});
