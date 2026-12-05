import { ChangeDetectionStrategy, Component } from '@angular/core';

import { MorningBriefSettings } from '../../components/morning-brief-settings/morning-brief-settings';
import { OrganizationSettings } from '../../components/organization-settings/organization-settings';
import { SettingsPageShell } from '../../components/settings-page-shell/settings-page-shell';

@Component({
  selector: 'app-organization-settings-page',
  imports: [SettingsPageShell, OrganizationSettings, MorningBriefSettings],
  template: `
    <app-settings-page-shell section="organization">
      <div class="flex flex-col gap-6">
        <app-organization-settings />
        <app-morning-brief-settings />
      </div>
    </app-settings-page-shell>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OrganizationSettingsPage {}
