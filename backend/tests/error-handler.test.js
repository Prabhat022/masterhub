jest.mock('../src/db', () => ({ query: jest.fn(), withTransaction: jest.fn(), pool: {} }));

const request = require('supertest');
const db = require('../src/db');
const { createApp } = require('../src/app');
const { USERS, authHeader } = require('./helpers');

const app = createApp();

describe('error responses', () => {
  it('404 for an unknown route, after the auth check', async () => {
    const res = await request(app).get('/api/nope').set(authHeader(USERS.analyst));
    expect(res.status).toBe(404);
    expect(res.body.message).toBe('Route GET /api/nope not found');
  });

  it('400 for a body that is not JSON', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email":');
    expect(res.status).toBe(400);
    expect(res.body.message).toBe('Request body is not valid JSON');
  });

  it('413 for an upload over the limit', async () => {
    const res = await request(app)
      .post('/api/imports/products/check')
      .set(authHeader(USERS.analyst))
      .set('Content-Type', 'application/octet-stream')
      .send(Buffer.alloc(11 * 1024 * 1024));
    expect(res.status).toBe(413);
  });

  it('500 without internal details for an unexpected error', async () => {
    db.query.mockRejectedValueOnce(new Error('ER_ACCESS_DENIED: secret detail'));
    const log = jest.spyOn(console, 'error').mockImplementation(() => {});

    const res = await request(app).get('/api/products/5').set(authHeader(USERS.analyst));

    expect(res.status).toBe(500);
    expect(res.body).toEqual({ message: 'Internal server error' });
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });
});
