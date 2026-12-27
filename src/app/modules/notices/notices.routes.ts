import { Routes } from '@angular/router';

export const NOTICES_ROUTES: Routes = [
  { path: '', loadComponent: () => import('./notices').then(m => m.Notices) },
];
