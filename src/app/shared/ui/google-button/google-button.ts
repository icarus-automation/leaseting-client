import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { NgOptimizedImage } from '@angular/common';

import { Button } from '../button/button';

/** Google's own sign-in look: white, the color "G", and the label beside it. */
@Component({
  selector: 'app-google-button',
  imports: [Button, NgOptimizedImage],
  host: { class: 'block' },
  template: `
    <button
      type="button"
      appButton variant="secondary" size="xl"
      class="w-full hover:border-border-strong"
      [loading]="loading()"
      [disabled]="disabled() || loading()"
      [attr.aria-busy]="loading() ? 'true' : null"
      (click)="pressed.emit()"
    >
      @if (loading()) {
        <span>Opening Google…</span>
      } @else {
        <img ngSrc="/brand/google-g.svg" width="18" height="18" alt="" aria-hidden="true" />
        <span>{{ label() }}</span>
      }
    </button>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GoogleButton {
  readonly label = input('Continue with Google');
  readonly loading = input(false);
  readonly disabled = input(false);
  readonly pressed = output<void>();
}
