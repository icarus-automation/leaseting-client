import { ChangeDetectionStrategy, Component } from '@angular/core';

import { AccountSettings } from '../../components/account-settings/account-settings';
import { SettingsPageShell } from '../../components/settings-page-shell/settings-page-shell';

@Component({
  selector: 'app-account-settings-page',
  imports: [SettingsPageShell, AccountSettings],
  template: `
    <app-settings-page-shell section="account">
      <app-account-settings />
    </app-settings-page-shell>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AccountSettingsPage {}
