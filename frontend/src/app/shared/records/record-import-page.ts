import { DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { apiErrorMessage } from '../../core/api/api-error';
import { ImportsApi } from '../../core/api/imports.api';
import { ImportReport } from '../../core/models';
import { ToastService } from '../../core/toast/toast.service';
import { EntityConfig } from './entity-config';

const MAX_FILE_MB = 10;

/**
 * Import from Excel in two steps: check the file (nothing saved, every problem listed by row),
 * then import it. The API saves all rows or none, so a half-imported file cannot happen.
 */
@Component({
  selector: 'app-record-import-page',
  imports: [DecimalPipe, RouterLink],
  templateUrl: './record-import-page.html',
})
export class RecordImportPage {
  /** From the route's data. */
  readonly entity = input.required<EntityConfig>();

  private readonly api = inject(ImportsApi);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);

  protected readonly file = signal<File | null>(null);
  protected readonly report = signal<ImportReport | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly checking = signal(false);
  protected readonly importing = signal(false);

  protected readonly canImport = computed(() => {
    const report = this.report();
    return report !== null && report.errorRows === 0 && report.readyRows > 0;
  });

  protected readonly fileSize = computed(() => {
    const size = this.file()?.size ?? 0;
    return size < 1024 * 1024 ? `${Math.max(1, Math.round(size / 1024))} KB` : `${(size / 1024 / 1024).toFixed(1)} MB`;
  });

  protected onFile(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    input.value = ''; // so choosing the same file again (after fixing it) still fires change
    this.report.set(null);
    this.error.set(null);
    this.file.set(file);
    if (!file) return;

    if (!file.name.toLowerCase().endsWith('.xlsx')) {
      this.error.set('Choose an .xlsx file (Excel Workbook). Save .xls or .csv files as .xlsx first.');
      this.file.set(null);
    } else if (file.size > MAX_FILE_MB * 1024 * 1024) {
      this.error.set(`The file is larger than ${MAX_FILE_MB} MB. Split it into smaller files.`);
      this.file.set(null);
    } else {
      this.check();
    }
  }

  protected check(): void {
    const file = this.file();
    if (!file) return;
    this.checking.set(true);
    this.error.set(null);
    this.api
      .check(this.entity().path, file)
      .pipe(finalize(() => this.checking.set(false)))
      .subscribe({
        next: (report) => this.report.set(report),
        error: (err: unknown) => {
          this.report.set(null);
          this.error.set(apiErrorMessage(err));
        },
      });
  }

  protected runImport(): void {
    const file = this.file();
    if (!file || !this.canImport()) return;
    const e = this.entity();
    this.importing.set(true);
    this.api
      .commit(e.path, file)
      .pipe(finalize(() => this.importing.set(false)))
      .subscribe({
        next: (result) => {
          const count = result.imported ?? 0;
          this.toast.success(
            `Imported ${count.toLocaleString('en')} ${(count === 1 ? e.label : e.plural).toLowerCase()} as drafts.`,
          );
          void this.router.navigate(['/', e.path]);
        },
        error: (err: unknown) => {
          // 422: something changed since the check (e.g. a code was taken); show the new report.
          if (err instanceof HttpErrorResponse && err.status === 422 && err.error?.errors) {
            this.report.set(err.error as ImportReport);
          }
          this.error.set(apiErrorMessage(err));
        },
      });
  }

  protected downloadTemplate(): void {
    const e = this.entity();
    this.api.template(e.path).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `${e.path}-import-template.xlsx`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      },
      error: (err: unknown) => this.toast.error(apiErrorMessage(err)),
    });
  }
}
