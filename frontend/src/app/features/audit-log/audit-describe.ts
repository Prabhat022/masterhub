import { AuditAction, AuditEntry, RecordStatus } from '../../core/models';
import { formatAmount } from '../../shared/format';
import { EntityConfig } from '../../shared/records/entity-config';
import { STATUS_LABELS } from '../../shared/status';

export const ACTION_LABELS: Record<AuditAction, string> = {
  CREATE: 'Created',
  IMPORT: 'Imported from Excel',
  UPDATE: 'Edited',
  SUBMIT: 'Submitted for approval',
  APPROVE: 'Approved',
  REJECT: 'Rejected',
};

export interface AuditChange {
  label: string;
  from: string;
  to: string;
}

export interface AuditView {
  title: string;
  /** For CREATE and IMPORT: the starting values. */
  values: { label: string; value: string }[];
  /** For UPDATE: field-by-field "old -> new". */
  changes: AuditChange[];
  comment: string | null;
}

function display(entity: EntityConfig, key: string, value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  if (key === 'status') return STATUS_LABELS[value as RecordStatus] ?? String(value);
  const field = entity.fields.find((f) => f.name === key);
  if (field?.kind === 'number') return formatAmount(value);
  return String(value);
}

function labelOf(entity: EntityConfig, key: string): string {
  if (key === 'status') return 'Status';
  return entity.fields.find((f) => f.name === key)?.label ?? key;
}

/** Turns one audit row into what the history list shows. */
export function describeAudit(entity: EntityConfig, entry: AuditEntry): AuditView {
  const before = entry.before ?? {};
  const after = entry.after ?? {};
  const view: AuditView = {
    title: ACTION_LABELS[entry.action] ?? entry.action,
    values: [],
    changes: [],
    comment: typeof after['comment'] === 'string' ? after['comment'] : null,
  };

  if (entry.action === 'CREATE' || entry.action === 'IMPORT') {
    view.values = entity.fields.map((f) => ({ label: f.label, value: display(entity, f.name, after[f.name]) }));
  } else if (entry.action === 'UPDATE') {
    // Field changes first, then the status change it caused (e.g. Approved -> Draft).
    const keys = Object.keys(after).sort((a, b) => Number(a === 'status') - Number(b === 'status'));
    view.changes = keys.map((key) => ({
      label: labelOf(entity, key),
      from: display(entity, key, before[key]),
      to: display(entity, key, after[key]),
    }));
  }
  return view;
}
