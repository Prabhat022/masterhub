import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { initials } from '../../shared/format';
import { ROLE_LABELS } from '../../shared/status';
import { AuthService } from '../auth/auth.service';
import { NotificationBell } from '../notifications/notification-bell';
import { Toasts } from './toasts';

/** Sidebar + top bar around every signed-in page. */
@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, NotificationBell, Toasts],
  template: `
    <div class="shell">
      <aside class="sidebar">
        <a class="brand" routerLink="/">
          <span class="brand-mark" aria-hidden="true">M</span>
          <span>MasterHub</span>
        </a>
        <nav class="nav" aria-label="Main">
          <a routerLink="/products" routerLinkActive="active">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 8 12 3 3 8v8l9 5 9-5V8Z" /><path d="m3 8 9 5 9-5M12 13v8" /></svg>
            Products
          </a>
          <a routerLink="/vendors" routerLinkActive="active">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 21V9l9-6 9 6v12" /><path d="M9 21v-6h6v6" /></svg>
            Vendors
          </a>
          <a routerLink="/approvals" routerLinkActive="active">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 11l3 3 8-8" /><path d="M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9" /></svg>
            Approvals
          </a>
        </nav>
        <p class="sidebar-note">Demo app · all data is fake</p>
      </aside>

      <div class="main">
        <header class="topbar">
          <app-notification-bell />
          @if (auth.user(); as user) {
            <div class="user-chip">
              <span class="avatar" aria-hidden="true">{{ initialsOf(user.fullName) }}</span>
              <span class="user-text">
                <span class="user-name">{{ user.fullName }}</span>
                <span class="user-role">{{ roleLabels[user.role] }}</span>
              </span>
            </div>
          }
          <button type="button" class="btn btn-ghost" (click)="auth.logout()">Sign out</button>
        </header>
        <main class="content">
          <router-outlet />
        </main>
      </div>
    </div>
    <app-toasts />
  `,
})
export class Shell {
  protected readonly auth = inject(AuthService);
  protected readonly roleLabels = ROLE_LABELS;
  protected readonly initialsOf = initials;
}
