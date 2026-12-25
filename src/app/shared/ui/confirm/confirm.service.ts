import { Injectable, inject } from '@angular/core';
import { ConfirmationService } from 'primeng/api';

export interface ConfirmOptions {
  /** A verb and noun question: "Archive property?" */
  header: string;
  /** Names the record it affects. */
  message: string;
  /** The same verb and noun: "Archive property" */
  acceptLabel: string;
  rejectLabel?: string;
  onAccept: () => void;
}

/**
 * PrimeNG's `icon` option renders a blank 2rem box here: icons are SVG
 * components and the primeicons font is never loaded.
 */
@Injectable({ providedIn: 'root' })
export class ConfirmService {
  private readonly confirmation = inject(ConfirmationService);

  /** Red, and focused on the safe button, so a stray Enter changes nothing. */
  danger(options: ConfirmOptions): void {
    this.open(options, 'danger');
  }

  proceed(options: ConfirmOptions): void {
    this.open(options, undefined);
  }

  /**
   * `autofocus` on the button, not PrimeNG's `defaultFocus`: 21.1 accepts that
   * option but never reads it. App turns off the dialog's own focus on show.
   */
  private open(options: ConfirmOptions, severity: 'danger' | undefined): void {
    const safeFirst = severity === 'danger';
    this.confirmation.confirm({
      header: options.header,
      message: options.message,
      acceptButtonProps: { label: options.acceptLabel, severity, autofocus: !safeFirst },
      rejectButtonProps: {
        label: options.rejectLabel ?? 'Cancel',
        severity: 'secondary',
        outlined: true,
        autofocus: safeFirst,
      },
      accept: options.onAccept,
    });
  }
}
