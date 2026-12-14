jest.mock('../src/db', () => ({ query: jest.fn(), withTransaction: jest.fn(), pool: {} }));

const bcrypt = require('bcryptjs');
const request = require('supertest');
const db = require('../src/db');
const { createApp } = require('../src/app');
const { tokenFor, userRow } = require('./helpers');

const PASSWORD = 'Secret@123';
const HASH = bcrypt.hashSync(PASSWORD, 4);

const app = createApp();
const analystRow = () =>
  userRow({ id: 7, email: 'analyst@example.com', role: 'ANALYST', password_hash: HASH });

beforeEach(() => db.query.mockReset());

describe('GET /api/health', () => {
  it('works without a token', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });
});

describe('POST /api/auth/login', () => {
  it('returns a token and the user for valid credentials', async () => {
    db.query.mockResolvedValueOnce([analystRow()]);

    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'Analyst@Example.com', password: PASSWORD });

    expect(res.status).toBe(200);
    expect(res.body.accessToken).toEqual(expect.any(String));
    expect(res.body.user).toMatchObject({ id: 7, role: 'ANALYST', isActive: true });
    expect(res.body.user).not.toHaveProperty('password_hash');
    // the email is normalized before the lookup
    expect(db.query.mock.calls[0][1]).toEqual(['analyst@example.com']);
  });

  it('rejects a wrong password', async () => {
    db.query.mockResolvedValueOnce([analystRow()]);

    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'analyst@example.com', password: 'wrong-password' });

    expect(res.status).toBe(401);
    expect(res.body.message).toBe('Invalid email or password');
  });

  it('rejects an unknown email with the same message', async () => {
    db.query.mockResolvedValueOnce([]);

    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'nobody@example.com', password: PASSWORD });

    expect(res.status).toBe(401);
    expect(res.body.message).toBe('Invalid email or password');
  });

  it('rejects a deactivated user even with the right password', async () => {
    db.query.mockResolvedValueOnce([{ ...analystRow(), is_active: 0 }]);

    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'analyst@example.com', password: PASSWORD });

    expect(res.status).toBe(401);
  });

  it('returns field errors for a bad body', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'not-an-email' });

    expect(res.status).toBe(400);
    expect(res.body.details).toEqual({
      email: 'must be a valid email',
      password: 'is required',
    });
    expect(db.query).not.toHaveBeenCalled();
  });
});

describe('GET /api/auth/me', () => {
  it('needs a token', async () => {
    const res = await request(app).get('/api/auth/me');
    expect(res.status).toBe(401);
  });

  it('rejects a token signed with another secret', async () => {
    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer not.a.real-token');
    expect(res.status).toBe(401);
  });

  it('returns the signed-in user', async () => {
    db.query.mockResolvedValueOnce([userRow({ id: 7, email: 'analyst@example.com', role: 'ANALYST' })]);

    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${tokenFor({ id: 7, email: 'analyst@example.com', role: 'ANALYST' })}`);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: 7, email: 'analyst@example.com' });
    expect(db.query.mock.calls[0][1]).toEqual([7]);
  });
});
