import { ChangeDetectionStrategy, Component } from '@angular/core';

import { Button } from '../../../../shared/ui/button/button';
import { PIcon } from '../../../../shared/ui/icon/icon';
import { SettingsPageShell } from '../../components/settings-page-shell/settings-page-shell';
import { PaymentDestinationSettings } from '../../components/payment-destination-settings/payment-destination-settings';

@Component({
  selector: 'app-payment-destinations-settings-page',
  imports: [Button, PIcon, SettingsPageShell, PaymentDestinationSettings],
  template: `
    <app-settings-page-shell section="payment-destinations">
      @if (settings.canMutate()) {
        <button
          shellActions
          type="button"
          appButton
          class="shrink-0"
          (click)="settings.openCreate()"
        >
          <svg pIcon="plus" [size]="13" aria-hidden="true"></svg>
          <span>Add destination</span>
        </button>
      }
      <app-payment-destination-settings #settings />
    </app-settings-page-shell>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PaymentDestinationsSettingsPage {}
