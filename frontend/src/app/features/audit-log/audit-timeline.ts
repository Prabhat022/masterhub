import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { apiErrorMessage } from '../../core/api/api-error';
import { AuditApi } from '../../core/api/audit.api';
import { AuditEntry } from '../../core/models';
import { EntityConfig } from '../../shared/records/entity-config';
import { describeAudit } from './audit-describe';

/** The full history of one record, newest first. */
@Component({
  selector: 'app-audit-timeline',
  imports: [DatePipe],
  template: `
    @if (error(); as message) {
      <div class="banner banner-danger">{{ message }}</div>
    } @else if (entries() === null) {
      <p class="muted">Loading history…</p>
    } @else {
      <ol class="timeline">
        @for (item of items(); track item.entry.id) {
          <li class="timeline-item" [class]="'timeline-item action-' + item.entry.action.toLowerCase()">
            <div class="timeline-head">
              <strong>{{ item.view.title }}</strong>
              <span class="muted small">by {{ item.entry.actor.name }} · {{ item.entry.createdAt | date: 'medium' }}</span>
            </div>
            @if (item.view.comment) {
              <blockquote class="timeline-comment">“{{ item.view.comment }}”</blockquote>
            }
            @if (item.view.changes.length > 0) {
              <ul class="timeline-changes">
                @for (c of item.view.changes; track c.label) {
                  <li><span class="muted">{{ c.label }}:</span> <s>{{ c.from }}</s> → <strong>{{ c.to }}</strong></li>
                }
              </ul>
            }
            @if (item.view.values.length > 0) {
              <ul class="timeline-changes">
                @for (v of item.view.values; track v.label) {
                  <li><span class="muted">{{ v.label }}:</span> {{ v.value }}</li>
                }
              </ul>
            }
          </li>
        } @empty {
          <li class="muted">No history yet.</li>
        }
      </ol>
    }
  `,
})
export class AuditTimeline {
  readonly entity = input.required<EntityConfig>();
  readonly recordId = input.required<number>();
  /** Bump to load again after a change. */
  readonly reloadKey = input(0);
  readonly loaded = output<AuditEntry[]>();

  private readonly api = inject(AuditApi);
  protected readonly entries = signal<AuditEntry[] | null>(null);
  protected readonly error = signal<string | null>(null);

  protected readonly items = computed(() => {
    const entity = this.entity();
    return [...(this.entries() ?? [])].reverse().map((entry) => ({ entry, view: describeAudit(entity, entry) }));
  });

  constructor() {
    effect(() => {
      const entity = this.entity();
      const id = this.recordId();
      this.reloadKey();
      untracked(() => this.load(entity, id));
    });
  }

  private load(entity: EntityConfig, id: number): void {
    this.api.list(entity.slug, id).subscribe({
      next: (entries) => {
        this.entries.set(entries);
        this.error.set(null);
        this.loaded.emit(entries);
      },
      error: (err: unknown) => this.error.set(apiErrorMessage(err, 'Could not load the history.')),
    });
  }
}
