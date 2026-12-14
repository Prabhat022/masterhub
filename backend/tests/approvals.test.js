jest.mock('../src/db', () => ({ query: jest.fn(), withTransaction: jest.fn(), pool: {} }));

const request = require('supertest');
const db = require('../src/db');
const { createApp } = require('../src/app');
const {
  USERS,
  approvalRow,
  authHeader,
  callsMatching,
  fakeTx,
  productRow,
} = require('./helpers');

const app = createApp();
let tx;

function useTx(handlers) {
  tx = fakeTx(handlers);
  db.withTransaction.mockImplementation((fn) => fn(tx));
}

const pendingApproval = { id: 3, entity_type: 'PRODUCT', entity_id: 5, status: 'PENDING', submitted_by: 7 };

beforeEach(() => {
  db.query.mockReset();
  db.withTransaction.mockReset();
});

describe('GET /api/approvals', () => {
  it('lists pending requests by default with the record code and name', async () => {
    db.query.mockResolvedValueOnce([approvalRow()]).mockResolvedValueOnce([{ total: 1 }]);

    const res = await request(app).get('/api/approvals').set(authHeader(USERS.reviewer));

    expect(res.status).toBe(200);
    expect(res.body.rows[0]).toMatchObject({
      id: 3,
      recordCode: 'BOLT-001',
      submittedBy: { id: 7, name: 'Demo Analyst' },
      decidedBy: null,
    });
    const [listCall] = callsMatching(db.query, /LIMIT/);
    expect(listCall.params).toEqual(['PENDING']);
  });

  it('mine=true shows only what you submitted', async () => {
    db.query.mockResolvedValueOnce([]).mockResolvedValueOnce([{ total: 0 }]);

    await request(app).get('/api/approvals?status=all&mine=true').set(authHeader(USERS.analyst));

    const [listCall] = callsMatching(db.query, /LIMIT/);
    expect(listCall.sql).toContain('WHERE ar.submitted_by = ?');
    expect(listCall.params).toEqual([7]);
  });
});

describe('POST /api/approvals/:id/approve', () => {
  it('is for reviewers only (not analysts, not admins)', async () => {
    for (const user of [USERS.analyst, USERS.admin]) {
      const res = await request(app).post('/api/approvals/3/approve').set(authHeader(user));
      expect(res.status).toBe(403);
    }
    expect(db.withTransaction).not.toHaveBeenCalled();
  });

  it('approves the record, closes the request, audits and notifies the submitter', async () => {
    useTx([
      [/^SELECT \* FROM approval_requests/, [pendingApproval]],
      [/^SELECT \* FROM products/, [productRow({ status: 'SUBMITTED', version: 2 })]],
    ]);
    db.query.mockResolvedValueOnce([approvalRow({ status: 'APPROVED', decided_by: 8 })]);

    const res = await request(app)
      .post('/api/approvals/3/approve')
      .set(authHeader(USERS.reviewer))
      .send({ comment: 'Looks good' });

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('APPROVED');

    const [recordUpdate] = callsMatching(tx.query, /^UPDATE products/);
    expect(recordUpdate.params).toEqual(['APPROVED', 8, 5]);

    const [requestUpdate] = callsMatching(tx.query, /^UPDATE approval_requests/);
    expect(requestUpdate.params).toEqual(['APPROVED', 8, 'Looks good', 3]);

    const [auditCall] = callsMatching(tx.query, /^INSERT INTO audit_logs/);
    expect(auditCall.params[2]).toBe('APPROVE');

    const [notify] = callsMatching(tx.query, /^INSERT INTO notifications/);
    expect(notify.params[0]).toBe(7); // the analyst who submitted
    expect(notify.params[2]).toBe('Product BOLT-001 was approved: Looks good');
  });

  it('refuses a request that was already decided', async () => {
    useTx([[/^SELECT \* FROM approval_requests/, [{ ...pendingApproval, status: 'REJECTED' }]]]);

    const res = await request(app).post('/api/approvals/3/approve').set(authHeader(USERS.reviewer));

    expect(res.status).toBe(409);
    expect(callsMatching(tx.query, /^UPDATE/)).toHaveLength(0);
  });

  it('refuses to let someone review their own submission', async () => {
    useTx([[/^SELECT \* FROM approval_requests/, [{ ...pendingApproval, submitted_by: 8 }]]]);

    const res = await request(app).post('/api/approvals/3/approve').set(authHeader(USERS.reviewer));

    expect(res.status).toBe(403);
  });

  it('returns 404 for a missing request', async () => {
    useTx([[/^SELECT \* FROM approval_requests/, []]]);

    const res = await request(app).post('/api/approvals/99/approve').set(authHeader(USERS.reviewer));

    expect(res.status).toBe(404);
  });
});

describe('POST /api/approvals/:id/reject', () => {
  it('needs a reason', async () => {
    const res = await request(app)
      .post('/api/approvals/3/reject')
      .set(authHeader(USERS.reviewer))
      .send({});

    expect(res.status).toBe(400);
    expect(res.body.details).toEqual({ comment: 'is required' });
  });

  it('rejects the record and tells the submitter why', async () => {
    useTx([
      [/^SELECT \* FROM approval_requests/, [pendingApproval]],
      [/^SELECT \* FROM products/, [productRow({ status: 'SUBMITTED', version: 2 })]],
    ]);
    db.query.mockResolvedValueOnce([approvalRow({ status: 'REJECTED' })]);

    const res = await request(app)
      .post('/api/approvals/3/reject')
      .set(authHeader(USERS.reviewer))
      .send({ comment: 'Price is wrong' });

    expect(res.status).toBe(200);
    const [recordUpdate] = callsMatching(tx.query, /^UPDATE products/);
    expect(recordUpdate.params[0]).toBe('REJECTED');

    const [notify] = callsMatching(tx.query, /^INSERT INTO notifications/);
    expect(notify.params[1]).toBe('REJECTED');
    expect(notify.params[2]).toBe('Product BOLT-001 was rejected: Price is wrong');
  });
});
