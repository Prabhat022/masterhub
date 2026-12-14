const { HttpError } = require('./http-error');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Checks a request body against a small schema and returns only the known fields.
 * Unknown fields are dropped. Throws a 400 with every field error at once.
 *
 * Rule options:
 *   required, nullable (null or '' clears the field)
 *   type: 'string' (default) | 'boolean' | 'number' | 'integer'
 *   text:   trim (default true; false for passwords), uppercase, minLength, maxLength,
 *           email, pattern + patternMessage, oneOf
 *   number: min, max, decimals
 */
function validate(input, schema) {
  const body = input && typeof input === 'object' ? input : {};
  const errors = {};
  const value = {};

  for (const [field, rule] of Object.entries(schema)) {
    const raw = body[field];

    if (isEmpty(raw, rule)) {
      if (rule.required) errors[field] = 'is required';
      else if (rule.nullable && raw !== undefined) value[field] = null;
      continue;
    }

    const error = check(raw, rule);
    if (error) errors[field] = error;
    else value[field] = typeof raw === 'string' ? normalizeText(raw, rule) : raw;
  }

  if (Object.keys(errors).length > 0) {
    throw new HttpError(400, 'Validation failed', errors);
  }
  return value;
}

function normalizeText(raw, rule) {
  let text = rule.trim === false ? raw : raw.trim();
  if (rule.uppercase) text = text.toUpperCase();
  return text;
}

function isEmpty(raw, rule) {
  if (raw === undefined || raw === null) return true;
  return typeof raw === 'string' && normalizeText(raw, rule) === '';
}

function check(raw, rule) {
  if (rule.type === 'boolean') {
    return typeof raw === 'boolean' ? null : 'must be true or false';
  }
  if (rule.type === 'number' || rule.type === 'integer') {
    return checkNumber(raw, rule);
  }
  if (typeof raw !== 'string') return 'must be text';

  const text = normalizeText(raw, rule);
  if (rule.minLength && text.length < rule.minLength) {
    return `must be at least ${rule.minLength} characters`;
  }
  if (rule.maxLength && text.length > rule.maxLength) {
    return `must be at most ${rule.maxLength} characters`;
  }
  if (rule.email && !EMAIL_RE.test(text)) return 'must be a valid email';
  if (rule.pattern && !rule.pattern.test(text)) return rule.patternMessage ?? 'has an invalid format';
  if (rule.oneOf && !rule.oneOf.includes(text)) return `must be one of ${rule.oneOf.join(', ')}`;
  return null;
}

function checkNumber(raw, rule) {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return 'must be a number';
  if (rule.type === 'integer' && !Number.isInteger(raw)) return 'must be a whole number';
  if (rule.min !== undefined && raw < rule.min) return `must be at least ${rule.min}`;
  if (rule.max !== undefined && raw > rule.max) return `must be at most ${rule.max}`;
  if (rule.decimals !== undefined) {
    const factor = 10 ** rule.decimals;
    if (Math.round(raw * factor) / factor !== raw) {
      return `must have at most ${rule.decimals} decimal places`;
    }
  }
  return null;
}

/** Parses a positive integer route param such as :id, or throws a 400. */
function parseId(raw) {
  if (!/^\d+$/.test(String(raw)) || Number(raw) < 1) {
    throw new HttpError(400, 'id must be a positive number');
  }
  return Number(raw);
}

module.exports = { validate, parseId };
