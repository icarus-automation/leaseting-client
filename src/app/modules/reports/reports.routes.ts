import { Routes } from '@angular/router';

import { anyPermissionGuard } from '../../core/auth/permission.guard';

export const REPORTS_ROUTES: Routes = [
  { path: '', loadComponent: () => import('./reports').then(m => m.Reports) },
  {
    path: 'portfolio-overview',
    canActivate: [anyPermissionGuard('reports:view_collections', 'reports:view_aging', 'reports:view_occupancy')],
    loadComponent: () =>
      import('./pages/portfolio-overview/portfolio-overview').then(m => m.PortfolioOverview),
  },
  {
    path: 'revenue-by-resident',
    canActivate: [anyPermissionGuard('reports:view_revenue')],
    loadComponent: () =>
      import('./pages/revenue-by-resident/revenue-by-resident').then(m => m.RevenueByResident),
  },
  {
    path: 'deposits-held',
    canActivate: [anyPermissionGuard('reports:view_deposits')],
    loadComponent: () => import('./pages/deposits-held/deposits-held').then(m => m.DepositsHeld),
  },
  {
    path: 'ar-aging-summary',
    canActivate: [anyPermissionGuard('reports:view_aging')],
    loadComponent: () =>
      import('./pages/ar-aging-summary/ar-aging-summary').then(m => m.ArAgingSummaryPage),
  },
  {
    path: 'ar-aging-detail',
    canActivate: [anyPermissionGuard('reports:view_aging')],
    loadComponent: () => import('./pages/ar-aging-detail/ar-aging-detail').then(m => m.ArAgingDetailPage),
  },
  {
    path: 'delinquency',
    canActivate: [anyPermissionGuard('reports:view_delinquency')],
    loadComponent: () => import('./pages/delinquency/delinquency').then(m => m.Delinquency),
  },
  {
    path: 'parking-revenue',
    canActivate: [anyPermissionGuard('reports:view_parking')],
    loadComponent: () => import('./pages/parking-revenue/parking-revenue').then(m => m.ParkingRevenue),
  },
  {
    path: 'shift-cash-variance',
    canActivate: [anyPermissionGuard('reports:view_parking')],
    loadComponent: () =>
      import('./pages/shift-cash-variance/shift-cash-variance').then(m => m.ShiftCashVariance),
  },
  {
    path: 'void-audit',
    canActivate: [anyPermissionGuard('reports:view_parking')],
    loadComponent: () => import('./pages/void-audit/void-audit').then(m => m.VoidAudit),
  },
  {
    path: 'active-passes',
    canActivate: [anyPermissionGuard('reports:view_parking')],
    loadComponent: () => import('./pages/active-passes/active-passes').then(m => m.ActivePasses),
  },
  {
    path: 'pass-payments',
    canActivate: [anyPermissionGuard('reports:view_parking')],
    loadComponent: () => import('./pages/pass-payments/pass-payments').then(m => m.PassPayments),
  },
  {
    path: 'unpaid-pass-bills',
    canActivate: [anyPermissionGuard('reports:view_parking')],
    loadComponent: () =>
      import('./pages/unpaid-pass-bills/unpaid-pass-bills').then(m => m.UnpaidPassBills),
  },
];
