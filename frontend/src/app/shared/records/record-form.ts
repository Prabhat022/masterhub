import { AbstractControl, FormControl, FormGroup, ValidationErrors, ValidatorFn, Validators } from '@angular/forms';
import { MasterRecord } from '../../core/models';
import { EntityConfig, FieldConfig } from './entity-config';

type FieldValue = string | number | null;

/** At most `places` decimal places (e.g. prices). */
export function decimalsValidator(places: number): ValidatorFn {
  const factor = 10 ** places;
  return (control: AbstractControl): ValidationErrors | null => {
    const value: unknown = control.value;
    if (typeof value !== 'number') return null;
    return Math.round(value * factor) / factor === value ? null : { decimals: { places } };
  };
}

/** The same limits the API checks, so most mistakes are caught before saving. */
export function validatorsFor(field: FieldConfig): ValidatorFn[] {
  const v: ValidatorFn[] = [];
  if (field.required) v.push(Validators.required);
  if (field.minLength !== undefined) v.push(Validators.minLength(field.minLength));
  if (field.maxLength !== undefined) v.push(Validators.maxLength(field.maxLength));
  if (field.pattern) v.push(Validators.pattern(field.pattern));
  if (field.kind === 'email') v.push(Validators.email);
  if (field.min !== undefined) v.push(Validators.min(field.min));
  if (field.max !== undefined) v.push(Validators.max(field.max));
  if (field.decimals !== undefined) v.push(decimalsValidator(field.decimals));
  return v;
}

export function buildRecordForm(entity: EntityConfig): FormGroup<Record<string, FormControl<FieldValue>>> {
  const controls: Record<string, FormControl<FieldValue>> = {};
  for (const field of entity.fields) {
    controls[field.name] = new FormControl<FieldValue>(null, validatorsFor(field));
  }
  return new FormGroup(controls);
}

/** Form values for a loaded record (missing fields become null). */
export function formValuesOf(entity: EntityConfig, record: MasterRecord): Record<string, FieldValue> {
  const values: Record<string, FieldValue> = {};
  for (const field of entity.fields) {
    const value = record[field.name];
    values[field.name] = typeof value === 'string' || typeof value === 'number' ? value : null;
  }
  return values;
}

/**
 * The body to send. Trims text, applies uppercase, turns '' into null.
 * When editing (`original` given), only changed fields are sent and immutable ones never.
 */
export function toPayload(
  entity: EntityConfig,
  values: Record<string, unknown>,
  original?: MasterRecord | null,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const field of entity.fields) {
    if (original && field.immutable) continue;

    let value = values[field.name];
    if (typeof value === 'string') {
      value = value.trim();
      if (field.uppercase) value = (value as string).toUpperCase();
    }
    if (value === '' || value === undefined) value = null;

    if (original) {
      const before = original[field.name] ?? null;
      if (value === before) continue;
      if (value === null && !field.nullable) continue; // the API would refuse it; the form says "Required"
    } else if (value === null) {
      continue;
    }
    out[field.name] = value;
  }
  return out;
}

/** The message to show under a field, client-side or from the API ("server"). */
export function errorText(field: FieldConfig, errors: ValidationErrors | null): string | null {
  if (!errors) return null;
  if (errors['server']) return String(errors['server']);
  if (errors['required']) return 'Required';
  if (errors['minlength']) return `At least ${errors['minlength'].requiredLength} characters`;
  if (errors['maxlength']) return `At most ${errors['maxlength'].requiredLength} characters`;
  if (errors['pattern']) return field.patternMessage ?? 'Invalid format';
  if (errors['email']) return 'Enter a valid email';
  if (errors['min']) return `Must be at least ${errors['min'].min}`;
  if (errors['max']) return `Must be at most ${errors['max'].max}`;
  if (errors['decimals']) return `At most ${errors['decimals'].places} decimal places`;
  return 'Invalid value';
}
