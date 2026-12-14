import { Component, ElementRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { EMPTY, catchError, switchMap, timer } from 'rxjs';
import { ENTITY_PATHS } from '../../shared/records/entity-config';
import { formatRelative } from '../../shared/format';
import { NotificationsApi } from '../api/notifications.api';
import { AppNotification, NotificationList } from '../models';

const POLL_MS = 30_000;

/** The bell is best effort: a failed call is simply tried again on the next poll. */
function retryOnNextPoll(): void {
  // nothing to do
}

/** Bell in the top bar. Polls every 30 s; clicking an item marks it read and opens the record. */
@Component({
  selector: 'app-notification-bell',
  host: { '(document:click)': 'onDocumentClick($event)' },
  template: `
    <button
      type="button"
      class="icon-btn"
      (click)="toggle()"
      [attr.aria-expanded]="open()"
      [attr.aria-label]="'Notifications, ' + data().unreadCount + ' unread'"
    >
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
        <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
        <path d="M13.73 21a2 2 0 0 1-3.46 0" />
      </svg>
      @if (data().unreadCount > 0) {
        <span class="count">{{ data().unreadCount > 99 ? '99+' : data().unreadCount }}</span>
      }
    </button>

    @if (open()) {
      <div class="menu notifications-menu">
        <div class="menu-header">
          <strong>Notifications</strong>
          @if (data().unreadCount > 0) {
            <button type="button" class="link-btn" (click)="markAll()">Mark all read</button>
          }
        </div>
        @for (n of data().items; track n.id) {
          <button type="button" class="notification" [class.unread]="!n.isRead" (click)="openItem(n)">
            <span class="dot" aria-hidden="true"></span>
            <span class="notification-body">
              <span>{{ n.message }}</span>
              <span class="muted small">{{ when(n.createdAt) }}</span>
            </span>
          </button>
        } @empty {
          <p class="muted empty">You're all caught up.</p>
        }
      </div>
    }
  `,
  styles: `
    :host { position: relative; display: inline-block; }
    .count {
      position: absolute; top: 2px; right: 2px; min-width: 16px; height: 16px; padding: 0 4px;
      border-radius: 8px; background: var(--danger); color: #fff; font-size: 10px; font-weight: 700;
      line-height: 16px; text-align: center;
    }
  `,
})
export class NotificationBell {
  private readonly api = inject(NotificationsApi);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly open = signal(false);
  protected readonly data = signal<NotificationList>({ unreadCount: 0, items: [] });

  constructor() {
    timer(0, POLL_MS)
      .pipe(
        switchMap(() => this.api.list().pipe(catchError(() => EMPTY))),
        takeUntilDestroyed(),
      )
      .subscribe((list) => this.data.set(list));
  }

  protected when(createdAt: string): string {
    return formatRelative(createdAt);
  }

  protected toggle(): void {
    this.open.update((v) => !v);
    if (this.open()) this.reload();
  }

  protected openItem(n: AppNotification): void {
    this.open.set(false);
    if (!n.isRead) this.api.markRead(n.id).subscribe({ next: () => this.reload(), error: retryOnNextPoll });
    if (n.entityType && n.entityId) {
      void this.router.navigate(['/', ENTITY_PATHS[n.entityType], n.entityId]);
    }
  }

  protected markAll(): void {
    this.api.markAllRead().subscribe({ next: () => this.reload(), error: retryOnNextPoll });
  }

  protected onDocumentClick(event: MouseEvent): void {
    if (this.open() && !this.host.nativeElement.contains(event.target as Node)) {
      this.open.set(false);
    }
  }

  private reload(): void {
    this.api.list().subscribe({ next: (list) => this.data.set(list), error: retryOnNextPoll });
  }
}
