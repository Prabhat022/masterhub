import { formatAmount, formatDateTime, formatRelative, initials } from './format';

describe('format', () => {
  it('shows amounts with two decimals and blanks anything else', () => {
    expect(formatAmount(12.5)).toMatch(/^12[.,]50$/);
    expect(formatAmount('12.5')).toBe('');
    expect(formatAmount(Number.NaN)).toBe('');
  });

  it('formats dates and ignores values that are not dates', () => {
    expect(formatDateTime('2026-01-01T10:00:00Z')).not.toBe('');
    expect(formatDateTime('not a date')).toBe('');
    expect(formatDateTime(42)).toBe('');
  });

  it('says how long ago something happened', () => {
    const now = new Date('2026-01-10T12:00:00Z');
    expect(formatRelative('2026-01-10T11:59:30Z', now)).toBe('just now');
    expect(formatRelative('2026-01-10T11:55:00Z', now)).toBe('5 min ago');
    expect(formatRelative('2026-01-10T09:00:00Z', now)).toBe('3 h ago');
    expect(formatRelative('2026-01-08T12:00:00Z', now)).toBe('2 d ago');
    expect(formatRelative('2025-12-01T12:00:00Z', now)).toBe(formatDateTime('2025-12-01T12:00:00Z'));
  });

  it('makes avatar initials from a name', () => {
    expect(initials('Demo Analyst')).toBe('DA');
    expect(initials('  ada  lovelace byron ')).toBe('AL');
  });
});
