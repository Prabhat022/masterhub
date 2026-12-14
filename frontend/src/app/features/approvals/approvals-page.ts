import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { apiErrorMessage } from '../../core/api/api-error';
import { ApprovalFilter, ApprovalsApi } from '../../core/api/approvals.api';
import { AuthService } from '../../core/auth/auth.service';
import { Approval, Page } from '../../core/models';
import { ToastService } from '../../core/toast/toast.service';
import { DecisionDialog } from '../../shared/decision-dialog';
import { ENTITY_LABELS, ENTITY_PATHS } from '../../shared/records/entity-config';
import { StatusBadge } from '../../shared/status-badge';

const PAGE_SIZE = 20;

interface PendingDecision {
  approval: Approval;
  action: 'APPROVE' | 'REJECT';
}

/** Reviewers approve or reject here; analysts follow what they submitted. */
@Component({
  selector: 'app-approvals-page',
  imports: [DatePipe, RouterLink, StatusBadge, DecisionDialog],
  templateUrl: './approvals-page.html',
})
export class ApprovalsPage {
  private readonly api = inject(ApprovalsApi);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);

  protected readonly tabs: { value: ApprovalFilter; label: string }[] = [
    { value: 'PENDING', label: 'Pending' },
    { value: 'APPROVED', label: 'Approved' },
    { value: 'REJECTED', label: 'Rejected' },
    { value: 'ALL', label: 'All' },
  ];
  protected readonly entityLabels = ENTITY_LABELS;
  protected readonly pageSize = PAGE_SIZE;

  protected readonly isReviewer = computed(() => this.auth.hasRole('REVIEWER'));
  protected readonly canSubmit = computed(() => this.auth.hasRole('ANALYST'));
  protected readonly status = signal<ApprovalFilter>('PENDING');
  /** Analysts start on "only mine"; reviewers see everyone's. */
  protected readonly mine = signal(this.auth.hasRole('ANALYST'));
  protected readonly offset = signal(0);

  protected readonly page = signal<Page<Approval> | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly decision = signal<PendingDecision | null>(null);
  protected readonly deciding = signal(false);
  protected readonly decisionError = signal<string | null>(null);

  protected readonly rangeText = computed(() => {
    const page = this.page();
    if (!page || page.total === 0) return '';
    const last = Math.min(page.offset + page.rows.length, page.total);
    return `${page.offset + 1}–${last} of ${page.total}`;
  });

  constructor() {
    effect(() => {
      const status = this.status();
      const mine = this.mine();
      const offset = this.offset();
      untracked(() => this.load(status, mine, offset));
    });
  }

  protected setStatus(status: ApprovalFilter): void {
    this.status.set(status);
    this.offset.set(0);
  }

  protected toggleMine(): void {
    this.mine.update((v) => !v);
    this.offset.set(0);
  }

  protected move(direction: 1 | -1): void {
    this.offset.update((o) => Math.max(0, o + direction * PAGE_SIZE));
  }

  protected recordLink(a: Approval): (string | number)[] {
    return ['/', ENTITY_PATHS[a.entityType], a.entityId];
  }

  protected ask(approval: Approval, action: 'APPROVE' | 'REJECT'): void {
    this.decisionError.set(null);
    this.decision.set({ approval, action });
  }

  protected decide(comment: string): void {
    const pending = this.decision();
    if (!pending) return;
    const { approval, action } = pending;
    const request$ =
      action === 'APPROVE'
        ? this.api.approve(approval.id, comment || undefined)
        : this.api.reject(approval.id, comment);

    this.deciding.set(true);
    this.decisionError.set(null);
    request$.pipe(finalize(() => this.deciding.set(false))).subscribe({
      next: () => {
        this.decision.set(null);
        this.toast.success(
          `${approval.recordCode} ${action === 'APPROVE' ? 'approved' : 'rejected'}. The analyst has been notified.`,
        );
        this.load(this.status(), this.mine(), this.offset());
      },
      error: (err: unknown) => this.decisionError.set(apiErrorMessage(err)),
    });
  }

  private load(status: ApprovalFilter, mine: boolean, offset: number): void {
    this.loading.set(true);
    this.api
      .list({ status, mine, limit: PAGE_SIZE, offset })
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (page) => {
          this.page.set(page);
          this.error.set(null);
        },
        error: (err: unknown) => this.error.set(apiErrorMessage(err)),
      });
  }
}
