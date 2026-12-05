import { Routes } from '@angular/router';

import { permissionGuard } from '../../core/auth/permission.guard';

export const HOME_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./home').then(m => m.Home),
  },
  {
    path: 'morning-brief',
    canActivate: [permissionGuard('morning_brief:view')],
    loadComponent: () =>
      import('./morning-brief/morning-brief-page/morning-brief-page').then(m => m.MorningBriefPage),
  },
];
