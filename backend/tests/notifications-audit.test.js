jest.mock('../src/db', () => ({ query: jest.fn(), withTransaction: jest.fn(), pool: {} }));

const request = require('supertest');
const db = require('../src/db');
const { createApp } = require('../src/app');
const { USERS, authHeader, callsMatching } = require('./helpers');

const app = createApp();

beforeEach(() => db.query.mockReset());

describe('notifications', () => {
  it('lists only the signed-in user\'s notifications with an unread count', async () => {
    db.query
      .mockResolvedValueOnce([
        { id: 1, type: 'APPROVED', message: 'Product BOLT-001 was approved', entity_type: 'PRODUCT', entity_id: 5, is_read: 0, created_at: new Date() },
      ])
      .mockResolvedValueOnce([{ unread: 1 }]);

    const res = await request(app).get('/api/notifications').set(authHeader(USERS.analyst));

    expect(res.status).toBe(200);
    expect(res.body.unreadCount).toBe(1);
    expect(res.body.items[0]).toMatchObject({ id: 1, isRead: false, entityType: 'PRODUCT' });
    expect(db.query.mock.calls[0][1]).toEqual([7]);
  });

  it('cannot mark someone else\'s notification as read', async () => {
    db.query.mockResolvedValueOnce({ affectedRows: 0 });

    const res = await request(app).patch('/api/notifications/42/read').set(authHeader(USERS.analyst));

    expect(res.status).toBe(404);
    const [call] = callsMatching(db.query, /^UPDATE notifications/);
    expect(call.sql).toContain('WHERE id = ? AND user_id = ?');
    expect(call.params).toEqual([42, 7]);
  });

  it('marks one as read', async () => {
    db.query.mockResolvedValueOnce({ affectedRows: 1 });

    const res = await request(app).patch('/api/notifications/1/read').set(authHeader(USERS.analyst));

    expect(res.status).toBe(204);
  });
});

describe('GET /api/audit', () => {
  it('returns the history of one record with who did what', async () => {
    db.query.mockResolvedValueOnce([
      {
        id: 10,
        action: 'UPDATE',
        actor_id: 7,
        actor_name: 'Demo Analyst',
        before_data: { unitPrice: 12.5 },
        after_data: '{"unitPrice":13}',
        created_at: new Date(),
      },
    ]);

    const res = await request(app).get('/api/audit?entity=product&id=5').set(authHeader(USERS.reviewer));

    expect(res.status).toBe(200);
    expect(res.body[0]).toMatchObject({
      action: 'UPDATE',
      actor: { id: 7, name: 'Demo Analyst' },
      before: { unitPrice: 12.5 },
      after: { unitPrice: 13 },
    });
    expect(db.query.mock.calls[0][1]).toEqual(['PRODUCT', 5]);
  });

  it('validates the entity name', async () => {
    const res = await request(app).get('/api/audit?entity=users&id=1').set(authHeader(USERS.reviewer));
    expect(res.status).toBe(400);
  });
});
