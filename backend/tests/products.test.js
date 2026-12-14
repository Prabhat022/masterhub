jest.mock('../src/db', () => ({ query: jest.fn(), withTransaction: jest.fn(), pool: {} }));

const request = require('supertest');
const db = require('../src/db');
const { createApp } = require('../src/app');
const { USERS, authHeader, callsMatching, fakeTx, productRow } = require('./helpers');

const app = createApp();
let tx;

/** Makes db.withTransaction run its callback against a fake transaction. */
function useTx(handlers) {
  tx = fakeTx(handlers);
  db.withTransaction.mockImplementation((fn) => fn(tx));
}

beforeEach(() => {
  db.query.mockReset();
  db.withTransaction.mockReset();
});

describe('GET /api/products', () => {
  it('returns a page of rows with the total', async () => {
    db.query.mockResolvedValueOnce([productRow()]).mockResolvedValueOnce([{ total: 1 }]);

    const res = await request(app).get('/api/products').set(authHeader(USERS.reviewer));

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ total: 1, limit: 50, offset: 0 });
    expect(res.body.rows[0]).toMatchObject({
      sku: 'BOLT-001',
      unitPrice: 12.5,
      status: 'DRAFT',
      version: 1,
      createdByName: 'Demo Analyst',
    });
    const [listCall] = callsMatching(db.query, /LIMIT/);
    expect(listCall.sql).toContain('ORDER BY t.updated_at DESC, t.id DESC LIMIT 50 OFFSET 0');
  });

  it('returns 400 for a field that cannot be sorted', async () => {
    const res = await request(app)
      .get('/api/products?sort=password_hash')
      .set(authHeader(USERS.analyst));
    expect(res.status).toBe(400);
    expect(db.query).not.toHaveBeenCalled();
  });
});

describe('POST /api/products', () => {
  const body = { sku: 'bolt-002', name: 'Hex bolt M10', category: 'Hardware', uom: 'ea', unitPrice: 15.75 };

  it('is for analysts only', async () => {
    const res = await request(app).post('/api/products').set(authHeader(USERS.reviewer)).send(body);
    expect(res.status).toBe(403);
  });

  it('returns every field error at once', async () => {
    const res = await request(app)
      .post('/api/products')
      .set(authHeader(USERS.analyst))
      .send({ sku: 'a b', uom: 'TONS', unitPrice: 1.234 });

    expect(res.status).toBe(400);
    expect(res.body.details).toEqual({
      sku: 'must be 3-40 letters, digits or dashes',
      name: 'is required',
      category: 'is required',
      uom: expect.stringMatching(/^must be one of/),
      unitPrice: 'must have at most 2 decimal places',
    });
  });

  it('creates a draft and writes a CREATE audit row in the same transaction', async () => {
    useTx([
      [/^INSERT INTO products/, { insertId: 9 }],
      [/^SELECT \* FROM products/, [productRow({ id: 9, sku: 'BOLT-002' })]],
    ]);
    db.query.mockResolvedValueOnce([productRow({ id: 9, sku: 'BOLT-002' })]);

    const res = await request(app).post('/api/products').set(authHeader(USERS.analyst)).send(body);

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ id: 9, status: 'DRAFT' });

    const [insert] = callsMatching(tx.query, /^INSERT INTO products/);
    expect(insert.params).toEqual(['BOLT-002', 'Hex bolt M10', 'Hardware', 'EA', 15.75, 7]);

    const [auditCall] = callsMatching(tx.query, /^INSERT INTO audit_logs/);
    expect(auditCall.params.slice(0, 4)).toEqual(['PRODUCT', 9, 'CREATE', 7]);
    expect(auditCall.params[4]).toBeNull(); // no "before" for a new record
  });

  it('returns 409 when the SKU already exists', async () => {
    useTx([
      [
        /^INSERT INTO products/,
        () => {
          throw Object.assign(new Error('dup'), { code: 'ER_DUP_ENTRY' });
        },
      ],
    ]);

    const res = await request(app).post('/api/products').set(authHeader(USERS.analyst)).send(body);

    expect(res.status).toBe(409);
    expect(res.body.message).toBe('Product BOLT-002 already exists');
  });
});

describe('PATCH /api/products/:id', () => {
  it('refuses a stale version (someone else saved first)', async () => {
    useTx([[/^SELECT \* FROM products/, [productRow({ version: 3 })]]]);

    const res = await request(app)
      .patch('/api/products/5')
      .set(authHeader(USERS.analyst))
      .send({ name: 'New name', version: 2 });

    expect(res.status).toBe(409);
    expect(callsMatching(tx.query, /^UPDATE/)).toHaveLength(0);
  });

  it('refuses to edit a record that is waiting for approval', async () => {
    useTx([[/^SELECT \* FROM products/, [productRow({ status: 'SUBMITTED' })]]]);

    const res = await request(app)
      .patch('/api/products/5')
      .set(authHeader(USERS.analyst))
      .send({ name: 'New name', version: 1 });

    expect(res.status).toBe(409);
    expect(res.body.message).toBe('Cannot edit a record that is SUBMITTED');
  });

  it('editing an approved record sends it back to DRAFT and audits only the changes', async () => {
    useTx([[/^SELECT \* FROM products/, [productRow({ status: 'APPROVED', version: 4 })]]]);
    db.query.mockResolvedValueOnce([productRow({ status: 'DRAFT', version: 5, unit_price: '13.00' })]);

    const res = await request(app)
      .patch('/api/products/5')
      .set(authHeader(USERS.analyst))
      .send({ unitPrice: 13, name: 'Hex bolt M8', version: 4 }); // name is unchanged

    expect(res.status).toBe(200);
    const [update] = callsMatching(tx.query, /^UPDATE products/);
    expect(update.sql).toContain('SET unit_price = ?, status = ?, version = version + 1');
    expect(update.params).toEqual([13, 'DRAFT', 7, 5]);

    const [auditCall] = callsMatching(tx.query, /^INSERT INTO audit_logs/);
    expect(JSON.parse(auditCall.params[4])).toEqual({ unitPrice: 12.5, status: 'APPROVED' });
    expect(JSON.parse(auditCall.params[5])).toEqual({ unitPrice: 13, status: 'DRAFT' });
  });

  it('needs the version in the body', async () => {
    const res = await request(app)
      .patch('/api/products/5')
      .set(authHeader(USERS.analyst))
      .send({ name: 'New name' });
    expect(res.status).toBe(400);
    expect(res.body.details).toEqual({ version: 'is required' });
  });
});

describe('POST /api/products/:id/submit', () => {
  it('moves DRAFT to SUBMITTED, opens an approval, audits and notifies reviewers', async () => {
    useTx([
      [/^SELECT \* FROM products/, [productRow()]],
      [/^INSERT INTO approval_requests/, { insertId: 3 }],
    ]);
    db.query.mockResolvedValueOnce([productRow({ status: 'SUBMITTED', version: 2 })]);

    const res = await request(app).post('/api/products/5/submit').set(authHeader(USERS.analyst));

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('SUBMITTED');

    const [update] = callsMatching(tx.query, /^UPDATE products/);
    expect(update.params).toEqual(['SUBMITTED', 7, 5]);

    const [approval] = callsMatching(tx.query, /^INSERT INTO approval_requests/);
    expect(approval.params).toEqual(['PRODUCT', 5, 7]);

    const [auditCall] = callsMatching(tx.query, /^INSERT INTO audit_logs/);
    expect(auditCall.params[2]).toBe('SUBMIT');
    expect(JSON.parse(auditCall.params[5])).toEqual({ status: 'SUBMITTED', approvalId: 3 });

    const [notify] = callsMatching(tx.query, /^INSERT INTO notifications/);
    expect(notify.sql).toContain('FROM users WHERE role = ?');
    expect(notify.params.at(-1)).toBe('REVIEWER');
  });

  it('refuses to submit twice', async () => {
    useTx([[/^SELECT \* FROM products/, [productRow({ status: 'SUBMITTED' })]]]);

    const res = await request(app).post('/api/products/5/submit').set(authHeader(USERS.analyst));

    expect(res.status).toBe(409);
    expect(callsMatching(tx.query, /^INSERT/)).toHaveLength(0);
  });

  it('returns 404 for a missing record', async () => {
    useTx([[/^SELECT \* FROM products/, []]]);

    const res = await request(app).post('/api/products/99/submit').set(authHeader(USERS.analyst));

    expect(res.status).toBe(404);
  });
});
