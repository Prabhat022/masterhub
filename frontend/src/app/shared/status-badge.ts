import { Component, computed, input } from '@angular/core';
import { ApprovalStatus, RecordStatus } from '../core/models';
import { STATUS_LABELS } from './status';

@Component({
  selector: 'app-status-badge',
  template: `<span class="badge" [class]="'badge badge-' + status().toLowerCase()">{{ label() }}</span>`,
})
export class StatusBadge {
  readonly status = input.required<RecordStatus | ApprovalStatus>();
  protected readonly label = computed(() => STATUS_LABELS[this.status()] ?? this.status());
}
