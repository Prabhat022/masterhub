import { DatePipe } from '@angular/common';
import {
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Observable, finalize } from 'rxjs';
import { apiErrorMessage, apiFieldErrors, isStatus } from '../../core/api/api-error';
import { RecordsApi } from '../../core/api/records.api';
import { AuthService } from '../../core/auth/auth.service';
import { AuditEntry, MasterRecord } from '../../core/models';
import { ToastService } from '../../core/toast/toast.service';
import { AuditTimeline } from '../../features/audit-log/audit-timeline';
import { StatusBadge } from '../status-badge';
import { EntityConfig, FieldConfig } from './entity-config';
import { buildRecordForm, errorText, formValuesOf, toPayload } from './record-form';

type RecordForm = FormGroup<Record<string, FormControl<string | number | null>>>;

const EDITABLE_STATUSES = new Set(['DRAFT', 'REJECTED', 'APPROVED']);

/** Create (/products/new) and view/edit (/products/:id) for any master entity. */
@Component({
  selector: 'app-record-form-page',
  imports: [ReactiveFormsModule, RouterLink, DatePipe, StatusBadge, AuditTimeline],
  templateUrl: './record-form-page.html',
})
export class RecordFormPage {
  /** From the route's data. */
  readonly entity = input.required<EntityConfig>();
  /** The :id route param; undefined on /new. */
  readonly id = input<string>();

  private readonly api = inject(RecordsApi);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);

  protected readonly form = signal<RecordForm | null>(null);
  protected readonly record = signal<MasterRecord | null>(null);
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly conflict = signal(false);
  protected readonly auditKey = signal(0);
  protected readonly rejection = signal<{ by: string; comment: string } | null>(null);

  protected readonly isNew = computed(() => !this.id());
  protected readonly isAnalyst = computed(() => this.auth.hasRole('ANALYST'));
  protected readonly isReviewer = computed(() => this.auth.hasRole('REVIEWER'));
  protected readonly canEdit = computed(() => {
    if (!this.isAnalyst()) return false;
    if (this.isNew()) return true;
    const status = this.record()?.status;
    return status !== undefined && EDITABLE_STATUSES.has(status);
  });
  protected readonly canSubmit = computed(
    () => this.isAnalyst() && this.record()?.status === 'DRAFT',
  );

  constructor() {
    effect(() => {
      const entity = this.entity();
      const id = this.id();
      untracked(() => this.init(entity, id));
    });
  }

  protected code(record: MasterRecord): string {
    return String(record[this.entity().codeField] ?? '');
  }

  protected name(record: MasterRecord): string {
    return String(record[this.entity().nameField] ?? '');
  }

  /** 0.01 for 2 decimals, so the number spinner moves by a cent. */
  protected stepOf(field: FieldConfig): string {
    return field.decimals !== undefined ? String(1 / 10 ** field.decimals) : 'any';
  }

  protected showError(form: RecordForm, field: FieldConfig): boolean {
    const control = form.controls[field.name];
    return !!control && control.invalid && (control.touched || control.dirty);
  }

  protected errorFor(form: RecordForm, field: FieldConfig): string | null {
    return errorText(field, form.controls[field.name]?.errors ?? null);
  }

  protected save(): void {
    const form = this.form();
    if (!form || this.saving()) return;
    if (form.invalid) {
      form.markAllAsTouched();
      return;
    }

    const entity = this.entity();
    const original = this.record();
    const payload = toPayload(entity, form.getRawValue(), original);
    if (original && Object.keys(payload).length === 0) {
      form.markAsPristine();
      this.toast.show('Nothing changed.');
      return;
    }

    const request$: Observable<MasterRecord> = original
      ? this.api.update(entity.path, original.id, { ...payload, version: original.version })
      : this.api.create(entity.path, payload);

    this.saving.set(true);
    this.error.set(null);
    this.conflict.set(false);
    request$.pipe(finalize(() => this.saving.set(false))).subscribe({
      next: (saved) => {
        if (original) {
          this.applyRecord(saved);
          this.auditKey.update((k) => k + 1);
          this.toast.success(
            original.status === 'APPROVED'
              ? `${entity.label} saved as a draft. Submit it to get it approved again.`
              : `${entity.label} saved.`,
          );
        } else {
          this.toast.success(`${entity.label} ${this.code(saved)} created as a draft.`);
          void this.router.navigate(['/', entity.path, saved.id], { replaceUrl: true });
        }
      },
      error: (err: unknown) => this.handleError(err, !!original),
    });
  }

  protected submitForApproval(): void {
    const record = this.record();
    if (!record) return;
    const entity = this.entity();
    this.saving.set(true);
    this.error.set(null);
    this.api
      .submit(entity.path, record.id)
      .pipe(finalize(() => this.saving.set(false)))
      .subscribe({
        next: (saved) => {
          this.applyRecord(saved);
          this.auditKey.update((k) => k + 1);
          this.toast.success(`${entity.label} ${this.code(saved)} sent to reviewers.`);
        },
        error: (err: unknown) => this.error.set(apiErrorMessage(err)),
      });
  }

  protected discard(): void {
    const record = this.record();
    if (record) this.applyRecord(record);
  }

  protected reload(): void {
    const record = this.record();
    if (record) this.load(record.id);
  }

  protected onAuditLoaded(entries: AuditEntry[]): void {
    const last = entries.at(-1);
    const comment = last?.after?.['comment'];
    this.rejection.set(
      last?.action === 'REJECT' && typeof comment === 'string'
        ? { by: last.actor.name, comment }
        : null,
    );
  }

  private init(entity: EntityConfig, id: string | undefined): void {
    this.form.set(buildRecordForm(entity));
    this.record.set(null);
    this.error.set(null);
    this.conflict.set(false);
    this.rejection.set(null);
    if (id) this.load(Number(id));
    else this.syncFormState();
  }

  private load(id: number): void {
    this.loading.set(true);
    this.conflict.set(false);
    this.api
      .get(this.entity().path, id)
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (record) => {
          this.applyRecord(record);
          this.auditKey.update((k) => k + 1);
        },
        error: (err: unknown) => this.error.set(apiErrorMessage(err)),
      });
  }

  /** Shows a record from the API: fills the form, marks it clean, locks what can't change. */
  private applyRecord(record: MasterRecord): void {
    this.record.set(record);
    this.form()?.reset(formValuesOf(this.entity(), record));
    this.syncFormState();
  }

  private syncFormState(): void {
    const form = this.form();
    if (!form) return;
    if (!this.canEdit()) {
      form.disable({ emitEvent: false });
      return;
    }
    form.enable({ emitEvent: false });
    if (!this.isNew()) {
      for (const field of this.entity().fields) {
        if (field.immutable) form.controls[field.name]?.disable({ emitEvent: false });
      }
    }
  }

  private handleError(err: unknown, editing: boolean): void {
    const form = this.form();
    for (const [field, message] of Object.entries(apiFieldErrors(err))) {
      const control = form?.controls[field];
      control?.setErrors({ server: message });
      control?.markAsTouched();
    }
    const message = apiErrorMessage(err);
    if (editing && isStatus(err, 409) && message.includes('changed by someone else')) {
      this.conflict.set(true);
      return;
    }
    this.error.set(message);
  }
}
