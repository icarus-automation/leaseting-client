import { Routes } from '@angular/router';

import { authGuard, guestGuard } from './core/auth/auth.guard';
import { anyPermissionGuard, permissionGuard } from './core/auth/permission.guard';
import { REPORT_PERMISSIONS } from './core/auth/permissions';

export const routes: Routes = [
  {
    path: 'login',
    canActivate: [guestGuard],
    loadChildren: () =>
      import('./modules/auth/auth.routes').then(m => m.AUTH_ROUTES),
  },
  {
    path: 'accept-invite',
    loadChildren: () =>
      import('./modules/auth/invite.routes').then(m => m.INVITE_ROUTES),
  },
  {
    path: 'set-password',
    loadChildren: () =>
      import('./modules/auth/password.routes').then(m => m.SET_PASSWORD_ROUTES),
  },
  {
    path: 'reset-password',
    loadChildren: () =>
      import('./modules/auth/password.routes').then(m => m.RESET_PASSWORD_ROUTES),
  },
  {
    // Public: an organization's privacy notice, at the stable link Settings shares.
    path: 'privacy',
    loadChildren: () =>
      import('./modules/privacy/privacy.routes').then(m => m.PRIVACY_ROUTES),
  },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./layout/main-layout/main-layout').then(m => m.MainLayout),
    children: [
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      {
        path: 'dashboard',
        loadChildren: () =>
          import('./modules/home/home.routes').then(m => m.HOME_ROUTES),
      },
      {
        path: 'calendar',
        canActivate: [permissionGuard('leases:view', 'bills:view')],
        loadComponent: () => import('./modules/calendar/calendar').then(m => m.OpsCalendar),
      },
      {
        path: 'kit',
        canActivate: [permissionGuard('kit:use')],
        loadChildren: () => import('./modules/kit/kit.routes').then(m => m.KIT_ROUTES),
      },
      {
        path: 'properties',
        canActivate: [permissionGuard('properties:view')],
        loadChildren: () =>
          import('./modules/properties/properties.routes').then(m => m.PROPERTIES_ROUTES),
      },
      {
        path: 'residents',
        loadChildren: () =>
          import('./modules/residents/residents.routes').then(m => m.RESIDENTS_ROUTES),
      },
      {
        path: 'leases',
        canActivate: [permissionGuard('leases:view')],
        loadChildren: () =>
          import('./modules/leases/leases.routes').then(m => m.LEASES_ROUTES),
      },
      {
        path: 'bills',
        loadChildren: () =>
          import('./modules/bills/bills.routes').then(m => m.BILLS_ROUTES),
      },
      {
        path: 'work-orders',
        canActivate: [permissionGuard('maintenance_requests:view')],
        loadChildren: () =>
          import('./modules/work-orders/work-orders.routes').then(m => m.WORK_ORDERS_ROUTES),
      },
      { path: 'maintenance', redirectTo: 'work-orders' },
      {
        path: 'notices',
        canActivate: [permissionGuard('announcements:view')],
        loadChildren: () =>
          import('./modules/notices/notices.routes').then(m => m.NOTICES_ROUTES),
      },
      {
        path: 'parking',
        canActivate: [permissionGuard('parking:view')],
        loadChildren: () =>
          import('./modules/parking/parking.routes').then(m => m.PARKING_ROUTES),
      },
      {
        path: 'parking-passes',
        canActivate: [permissionGuard('parking:view')],
        loadChildren: () =>
          import('./modules/parking-passes/parking-passes.routes').then(m => m.PARKING_PASS_ROUTES),
      },
      {
        path: 'reports',
        canActivate: [anyPermissionGuard(...REPORT_PERMISSIONS)],
        loadChildren: () =>
          import('./modules/reports/reports.routes').then(m => m.REPORTS_ROUTES),
      },
      {
        path: 'audit-log',
        canActivate: [permissionGuard('audit_log:view')],
        data: { contentWidth: 'wide' },
        loadChildren: () =>
          import('./modules/audit-log/audit-log.routes').then(m => m.AUDIT_LOG_ROUTES),
      },
      {
        path: 'settings',
        data: { contentWidth: 'standard' },
        loadChildren: () =>
          import('./modules/settings/settings.routes').then(m => m.SETTINGS_ROUTES),
      },
      {
        path: 'no-access',
        loadComponent: () => import('./modules/no-access/no-access').then(m => m.NoAccess),
      },
    ],
  },
  {
    path: '**',
    loadComponent: () =>
      import('./modules/not-found/not-found').then(m => m.NotFound),
  },
];
