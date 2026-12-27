import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { PIcon } from '../../../shared/ui/icon/icon';
import { AuthLayout } from '../auth-layout/auth-layout';
import { RequestReset } from '../request-reset/request-reset';

@Component({
  selector: 'app-forgot-password',
  imports: [RouterLink, PIcon, AuthLayout, RequestReset],
  templateUrl: './forgot-password.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ForgotPassword {
  /** The address the page before was about, passed as navigation state to keep it out of the URL. */
  readonly email = emailOf(inject(Router).getCurrentNavigation()?.extras.state);
}

function emailOf(state: Record<string, unknown> | undefined): string {
  return typeof state?.['email'] === 'string' ? state['email'] : '';
}
