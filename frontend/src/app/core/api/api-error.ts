import { HttpErrorResponse } from '@angular/common/http';
import { ApiErrorBody } from '../models';

function body(err: unknown): Partial<ApiErrorBody> | null {
  if (!(err instanceof HttpErrorResponse)) return null;
  const value = err.error as unknown;
  return value && typeof value === 'object' ? (value as Partial<ApiErrorBody>) : null;
}

/** A sentence to show the user for a failed API call. */
export function apiErrorMessage(err: unknown, fallback = 'Something went wrong. Please try again.') {
  if (err instanceof HttpErrorResponse && err.status === 0) {
    return 'Cannot reach the server. Is the API running?';
  }
  const message = body(err)?.message;
  return typeof message === 'string' && message.trim() !== '' ? message : fallback;
}

/** Per-field messages from a 400 "Validation failed" response, e.g. { sku: 'is required' }. */
export function apiFieldErrors(err: unknown): Record<string, string> {
  return body(err)?.details ?? {};
}

export function isStatus(err: unknown, status: number): boolean {
  return err instanceof HttpErrorResponse && err.status === status;
}
