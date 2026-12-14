jest.mock('../src/db', () => ({ query: jest.fn(), withTransaction: jest.fn(), pool: {} }));

const request = require('supertest');
const db = require('../src/db');
const { createApp } = require('../src/app');
const { tokenFor, userRow } = require('./helpers');

const app = createApp();
const admin = { id: 1, email: 'admin@example.com', role: 'ADMIN' };
const analyst = { id: 7, email: 'analyst@example.com', role: 'ANALYST' };
const reviewer = { id: 8, email: 'reviewer@example.com', role: 'REVIEWER' };
const auth = (user) => ({ Authorization: `Bearer ${tokenFor(user)}` });

beforeEach(() => db.query.mockReset());

describe('roles on /api/users', () => {
  it('forbids an analyst', async () => {
    const res = await request(app).get('/api/users').set(auth(analyst));
    expect(res.status).toBe(403);
    expect(db.query).not.toHaveBeenCalled();
  });

  it('forbids a reviewer', async () => {
    const res = await request(app).get('/api/users').set(auth(reviewer));
    expect(res.status).toBe(403);
  });

  it('lets an admin list users', async () => {
    db.query.mockResolvedValueOnce([userRow(), userRow({ id: 7, role: 'ANALYST' })]);

    const res = await request(app).get('/api/users').set(auth(admin));

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);
  });
});

describe('POST /api/users', () => {
  const body = {
    email: '  New.User@Example.com ',
    fullName: 'New User',
    role: 'ANALYST',
    password: 'Password@1',
  };

  it('creates a user with a hashed password and a normalized email', async () => {
    db.query
      .mockResolvedValueOnce({ insertId: 10 })
      .mockResolvedValueOnce([userRow({ id: 10, email: 'new.user@example.com', role: 'ANALYST' })]);

    const res = await request(app).post('/api/users').set(auth(admin)).send(body);

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ id: 10, email: 'new.user@example.com' });
    const [email, hash] = db.query.mock.calls[0][1];
    expect(email).toBe('new.user@example.com');
    expect(hash).toMatch(/^\$2[aby]\$/);
  });

  it('returns 409 for a duplicate email', async () => {
    db.query.mockRejectedValueOnce(Object.assign(new Error('dup'), { code: 'ER_DUP_ENTRY' }));

    const res = await request(app).post('/api/users').set(auth(admin)).send(body);

    expect(res.status).toBe(409);
  });

  it('rejects an unknown role', async () => {
    const res = await request(app)
      .post('/api/users')
      .set(auth(admin))
      .send({ ...body, role: 'SUPERUSER' });

    expect(res.status).toBe(400);
    expect(res.body.details.role).toMatch(/must be one of/);
  });
});

describe('PATCH /api/users/:id', () => {
  it('lets an admin change another user', async () => {
    db.query
      .mockResolvedValueOnce([userRow({ id: 7, role: 'ANALYST' })])
      .mockResolvedValueOnce({ affectedRows: 1 })
      .mockResolvedValueOnce([userRow({ id: 7, role: 'REVIEWER' })]);

    const res = await request(app)
      .patch('/api/users/7')
      .set(auth(admin))
      .send({ role: 'REVIEWER' });

    expect(res.status).toBe(200);
    expect(res.body.role).toBe('REVIEWER');
  });

  it('stops an admin from demoting themselves', async () => {
    db.query.mockResolvedValueOnce([userRow({ id: 1 })]);

    const res = await request(app).patch('/api/users/1').set(auth(admin)).send({ role: 'ANALYST' });

    expect(res.status).toBe(400);
  });

  it('stops an admin from deactivating themselves', async () => {
    db.query.mockResolvedValueOnce([userRow({ id: 1 })]);

    const res = await request(app).patch('/api/users/1').set(auth(admin)).send({ isActive: false });

    expect(res.status).toBe(400);
  });

  it('rejects a non-numeric id', async () => {
    const res = await request(app).patch('/api/users/abc').set(auth(admin)).send({});
    expect(res.status).toBe(400);
  });
});
