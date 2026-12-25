import { Component, ChangeDetectionStrategy } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ConfirmDialog } from 'primeng/confirmdialog';
import { Dialog } from 'primeng/dialog';
import type { ConfirmDialogPassThrough } from 'primeng/types/confirmdialog';

import { AppToast } from './shared/ui/toast/toast';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, AppToast, ConfirmDialog],
  templateUrl: './app.html',
  styleUrl: './app.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {
  /**
   * ConfirmService picks which button has focus. Left alone, the dialog inside
   * p-confirmdialog moves it to Cancel half a second after every confirm opens.
   * PrimeNG has no input for that, so this reaches it through pass-through.
   */
  readonly confirmPassThrough: ConfirmDialogPassThrough = {
    root: ({ instance }) => {
      if (instance instanceof Dialog) instance.focusOnShow = false;
      return {};
    },
  };
}
