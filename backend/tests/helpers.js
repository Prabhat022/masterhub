const jwt = require('jsonwebtoken');

/** Signs a token the same way auth.service does, for calling protected routes in tests. */
function tokenFor({ id, email, role }) {
  return jwt.sign({ email, role }, process.env.JWT_SECRET, { subject: String(id) });
}

function authHeader(user) {
  return { Authorization: `Bearer ${tokenFor(user)}` };
}

const USERS = Object.freeze({
  admin: { id: 1, email: 'admin@example.com', role: 'ADMIN' },
  analyst: { id: 7, email: 'analyst@example.com', role: 'ANALYST' },
  reviewer: { id: 8, email: 'reviewer@example.com', role: 'REVIEWER' },
});

/** A users table row as mysql2 returns it. */
function userRow(overrides = {}) {
  return {
    id: 1,
    email: 'admin@example.com',
    full_name: 'Demo Admin',
    role: 'ADMIN',
    is_active: 1,
    created_at: new Date('2026-01-01T00:00:00Z'),
    ...overrides,
  };
}

/** A products table row as mysql2 returns it (DECIMAL comes back as a string). */
function productRow(overrides = {}) {
  return {
    id: 5,
    sku: 'BOLT-001',
    name: 'Hex bolt M8',
    category: 'Hardware',
    uom: 'EA',
    unit_price: '12.50',
    status: 'DRAFT',
    version: 1,
    created_by: 7,
    created_by_name: 'Demo Analyst',
    updated_by: null,
    created_at: new Date('2026-01-01T00:00:00Z'),
    updated_at: new Date('2026-01-01T00:00:00Z'),
    ...overrides,
  };
}

/** An approval_requests row joined the way approvals.service selects it. */
function approvalRow(overrides = {}) {
  return {
    id: 3,
    entity_type: 'PRODUCT',
    entity_id: 5,
    status: 'PENDING',
    comment: null,
    submitted_by: 7,
    submitted_by_name: 'Demo Analyst',
    submitted_at: new Date('2026-01-02T00:00:00Z'),
    decided_by: null,
    decided_by_name: null,
    decided_at: null,
    record_code: 'BOLT-001',
    record_name: 'Hex bolt M8',
    ...overrides,
  };
}

/**
 * A fake transaction. `handlers` is a list of [regex, result] pairs: the first regex that
 * matches the SQL decides the result (a value, or a function of (sql, params)).
 * Anything else returns { affectedRows: 1 }. Every call is kept in tx.query.mock.calls.
 */
function fakeTx(handlers = []) {
  return {
    query: jest.fn(async (sql, params) => {
      const text = sql.replace(/\s+/g, ' ').trim();
      for (const [re, result] of handlers) {
        if (re.test(text)) return typeof result === 'function' ? result(text, params) : result;
      }
      return { affectedRows: 1 };
    }),
  };
}

/** Finds the calls of a fake tx (or mocked db.query) whose SQL matches the regex. */
function callsMatching(mockFn, re) {
  return mockFn.mock.calls
    .map(([sql, params]) => ({ sql: sql.replace(/\s+/g, ' ').trim(), params }))
    .filter((call) => re.test(call.sql));
}

module.exports = {
  tokenFor,
  authHeader,
  USERS,
  userRow,
  productRow,
  approvalRow,
  fakeTx,
  callsMatching,
};
