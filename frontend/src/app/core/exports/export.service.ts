import { Injectable, computed, inject, signal } from '@angular/core';
import { Subscription, switchMap, takeWhile, timer } from 'rxjs';
import { apiErrorMessage } from '../api/api-error';
import { ExportsApi } from '../api/exports.api';
import { QueryParams } from '../api/records.api';
import { ExportJob } from '../models';
import { ToastService } from '../toast/toast.service';

const POLL_MS = 1000;

/**
 * Starts an export, follows its progress and downloads the file when it is ready.
 * It lives at the root, so the download still happens if the user moves to another page.
 */
@Injectable({ providedIn: 'root' })
export class ExportService {
  private readonly api = inject(ExportsApi);
  private readonly toast = inject(ToastService);
  private poll?: Subscription;

  private readonly starting = signal(false);
  /** The latest export of this session, finished or not. */
  readonly job = signal<ExportJob | null>(null);

  /** One export at a time, the same rule as the API's lock. */
  readonly busy = computed(() => {
    const job = this.job();
    return this.starting() || job?.status === 'QUEUED' || job?.status === 'RUNNING';
  });

  /** "Starting…", "Exporting 45%". */
  readonly progressText = computed(() => {
    const job = this.job();
    if (!job || job.status === 'QUEUED' || !job.totalRows) return 'Starting export…';
    return `Exporting ${Math.floor((job.rowsWritten / job.totalRows) * 100)}%`;
  });

  start(entityPath: string, filters: QueryParams): void {
    if (this.busy()) return;
    this.starting.set(true);
    this.api.start(entityPath, filters).subscribe({
      next: (job) => {
        this.starting.set(false);
        this.job.set(job);
        this.follow(job.id);
      },
      error: (err: unknown) => {
        this.starting.set(false);
        this.toast.error(apiErrorMessage(err));
      },
    });
  }

  private follow(id: string): void {
    this.poll?.unsubscribe();
    this.poll = timer(POLL_MS, POLL_MS)
      .pipe(
        switchMap(() => this.api.get(id)),
        takeWhile((job) => job.status === 'QUEUED' || job.status === 'RUNNING', true),
      )
      .subscribe({
        next: (job) => {
          this.job.set(job);
          if (job.status === 'DONE') this.download(job);
          if (job.status === 'FAILED') this.toast.error(job.error ?? 'The export failed.');
        },
        error: (err: unknown) => {
          this.job.set(null);
          this.toast.error(apiErrorMessage(err));
        },
      });
  }

  private download(job: ExportJob): void {
    const link = document.createElement('a');
    link.href = this.api.fileUrl(job);
    link.download = job.fileName ?? '';
    document.body.appendChild(link);
    link.click();
    link.remove();
    const rows = (job.totalRows ?? 0).toLocaleString('en');
    this.toast.success(`Export ready: ${rows} rows in ${job.fileName}.`);
  }
}
