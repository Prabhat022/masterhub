import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './core/auth/auth.guard';
import { Shell } from './core/layout/shell';

export const routes: Routes = [
  {
    path: 'login',
    title: 'Sign in · MasterHub',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/auth/login-page').then((m) => m.LoginPage),
  },
  {
    path: '',
    component: Shell,
    canActivate: [authGuard],
    canActivateChild: [authGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'products' },
      { path: 'products', loadChildren: () => import('./features/products/products.routes') },
      { path: 'vendors', loadChildren: () => import('./features/vendors/vendors.routes') },
      {
        path: 'approvals',
        title: 'Approvals · MasterHub',
        loadComponent: () =>
          import('./features/approvals/approvals-page').then((m) => m.ApprovalsPage),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
