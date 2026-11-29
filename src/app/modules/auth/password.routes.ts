import { Routes } from '@angular/router';

/** Public: an invite email links to `/set-password?token=…`, signed in or not. */
export const SET_PASSWORD_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./set-password/set-password').then(m => m.SetPassword),
  },
];

/** Public: a password reset email links to `/reset-password?token=…`, signed in or not. */
export const RESET_PASSWORD_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./reset-password/reset-password').then(m => m.ResetPassword),
  },
];
