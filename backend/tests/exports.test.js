jest.mock('../src/db', () => ({
  query: jest.fn(),
  withTransaction: jest.fn(),
  stream: jest.fn(),
  pool: {},
}));
jest.mock('../src/modules/exports/export-runner', () => ({ runExport: jest.fn() }));

const fs = require('fs');
const path = require('path');
const ExcelJS = require('exceljs');
const request = require('supertest');
const config = require('../src/config');
const db = require('../src/db');
const lock = require('../src/lib/lock');
const { createApp } = require('../src/app');
const runner = require('../src/modules/exports/export-runner');
const { products } = require('../src/modules/entities');
const { writeRecordsXlsx } = require('../src/modules/exports/xlsx-writer');
const { USERS, authHeader, callsMatching, fakeTx, productRow, tokenFor } = require('./helpers');

const app = createApp();
const JOB_ID = '3f0c8a52-6c1e-4d7b-9a51-0f2b7d1c9e44';
const LOCK_KEY = `export:user:${USERS.analyst.id}`;

function jobRow(overrides = {}) {
  return {
    id: JOB_ID,
    entity_type: 'PRODUCT',
    status: 'QUEUED',
    requested_by: USERS.analyst.id,
    filters: {},
    row_count: null,
    rows_written: 0,
    file_path: null,
    error: null,
    created_at: new Date('2026-03-01T10:00:00Z'),
    finished_at: null,
    ...overrides,
  };
}

/** Routes db.query by SQL, like a fake transaction. */
function useDb(handlers) {
  const fake = fakeTx(handlers);
  db.query.mockImplementation((sql, params) => fake.query(sql, params));
}

const nextTick = () => new Promise((resolve) => setImmediate(resolve));

beforeEach(async () => {
  db.query.mockReset();
  db.stream.mockReset();
  runner.runExport.mockReset();
  const holder = await lock.holder(LOCK_KEY);
  if (holder) await lock.release(LOCK_KEY, holder);
});

describe('POST /api/exports/:entity', () => {
  it('queues a job with the grid filters and runs it in the background', async () => {
    useDb([[/SELECT \* FROM export_jobs/, (_sql, [id]) => [jobRow({ id })]]]);

    const res = await request(app)
      .post('/api/exports/products')
      .set(authHeader(USERS.analyst))
      .send({ filters: { search: 'bolt', status: 'DRAFT', sort: '-unitPrice', limit: '50' } });

    expect(res.status).toBe(202);
    expect(res.body).toMatchObject({ entityType: 'PRODUCT', status: 'QUEUED' });
    expect(res.body.downloadPath).toBeUndefined();

    const [insert] = callsMatching(db.query, /INSERT INTO export_jobs/);
    expect(JSON.parse(insert.params[3])).toEqual({ search: 'bolt', status: 'DRAFT', sort: '-unitPrice' });

    await nextTick();
    expect(runner.runExport).toHaveBeenCalledWith(
      expect.objectContaining({ jobId: res.body.id, lockKey: LOCK_KEY }),
    );
  });

  it('refuses a second export while the first is still running', async () => {
    useDb([
      [/SELECT \* FROM export_jobs/, (_sql, [id]) => [jobRow({ id })]],
      [/SELECT status FROM export_jobs/, [{ status: 'RUNNING' }]],
    ]);
    await request(app).post('/api/exports/products').set(authHeader(USERS.analyst)).send({});

    const res = await request(app).post('/api/exports/products').set(authHeader(USERS.analyst)).send({});

    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/already have an export running/);
    expect(callsMatching(db.query, /INSERT INTO export_jobs/)).toHaveLength(1);
  });

  it('frees a lock left behind by a job that already ended', async () => {
    await lock.acquire(LOCK_KEY, 'old-job', 60);
    useDb([
      [/SELECT \* FROM export_jobs/, (_sql, [id]) => [jobRow({ id })]],
      [/SELECT status FROM export_jobs/, [{ status: 'FAILED' }]],
    ]);

    const res = await request(app).post('/api/exports/products').set(authHeader(USERS.analyst)).send({});

    expect(res.status).toBe(202);
    expect(await lock.holder(LOCK_KEY)).toBe(res.body.id);
  });

  it('checks the filters before queueing anything', async () => {
    const res = await request(app)
      .post('/api/exports/products')
      .set(authHeader(USERS.reviewer))
      .send({ filters: { sort: 'password_hash' } });

    expect(res.status).toBe(400);
    expect(db.query).not.toHaveBeenCalled();
    expect(await lock.holder(`export:user:${USERS.reviewer.id}`)).toBeNull();
  });

  it('only exports master entities', async () => {
    const res = await request(app).post('/api/exports/users').set(authHeader(USERS.admin)).send({});
    expect(res.status).toBe(404);
  });

  it('needs a login', async () => {
    const res = await request(app).post('/api/exports/products').send({});
    expect(res.status).toBe(401);
  });
});

describe('GET /api/exports/:id', () => {
  it("does not show another user's export", async () => {
    useDb([[/SELECT \* FROM export_jobs/, []]]);

    const res = await request(app).get(`/api/exports/${JOB_ID}`).set(authHeader(USERS.reviewer));

    expect(res.status).toBe(404);
    const [select] = callsMatching(db.query, /SELECT \* FROM export_jobs/);
    expect(select.params).toEqual([JOB_ID, USERS.reviewer.id]);
  });

  it('rejects an id that is not a UUID', async () => {
    const res = await request(app).get('/api/exports/1%20OR%201=1').set(authHeader(USERS.analyst));
    expect(res.status).toBe(400);
  });
});

describe('downloading a finished export', () => {
  const filePath = path.join(config.exports.dir, `${JOB_ID}.xlsx`);
  const doneRow = jobRow({ status: 'DONE', row_count: 2, rows_written: 2, file_path: `${JOB_ID}.xlsx` });

  beforeEach(() => fs.rmSync(filePath, { force: true }));
  afterAll(() => fs.rmSync(filePath, { force: true }));

  async function downloadPath() {
    useDb([[/FROM export_jobs/, [doneRow]]]);
    const res = await request(app).get(`/api/exports/${JOB_ID}`).set(authHeader(USERS.analyst));
    expect(res.body).toMatchObject({ status: 'DONE', fileName: 'products-2026-03-01.xlsx' });
    return res.body.downloadPath;
  }

  it('sends the file through the signed link, without a bearer header', async () => {
    fs.mkdirSync(config.exports.dir, { recursive: true });
    fs.writeFileSync(filePath, 'xlsx bytes');

    const res = await request(app).get(`/api${await downloadPath()}`);

    expect(res.status).toBe(200);
    expect(res.headers['content-disposition']).toContain('products-2026-03-01.xlsx');
    expect(res.headers['cache-control']).toBe('no-store');
  });

  it('answers 410 once the file has been cleaned up', async () => {
    const res = await request(app).get(`/api${await downloadPath()}`);
    expect(res.status).toBe(410);
  });

  it('refuses a missing or forged token, and a login token', async () => {
    useDb([[/FROM export_jobs/, [doneRow]]]);
    for (const token of ['', 'forged', tokenFor(USERS.analyst)]) {
      const res = await request(app).get(`/api/exports/${JOB_ID}/file?token=${token}`);
      expect(res.status).toBe(401);
    }
  });

  it('refuses a link for one export used to open another', async () => {
    const link = await downloadPath();
    const other = link.replace(JOB_ID, '00000000-0000-4000-8000-000000000000');
    const res = await request(app).get(`/api${other}`);
    expect(res.status).toBe(401);
  });

  it('does not let a download token act as a login', async () => {
    const token = decodeURIComponent((await downloadPath()).split('token=')[1]);
    const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(401);
  });
});

describe('writeRecordsXlsx', () => {
  it('writes a header row and one row per record', async () => {
    const file = path.join(config.exports.dir, 'writer-test.xlsx');
    fs.mkdirSync(config.exports.dir, { recursive: true });
    const progress = jest.fn();

    const count = await writeRecordsXlsx(
      products,
      [productRow(), productRow({ id: 6, sku: 'BOLT-002', unit_price: '3.10', status: 'APPROVED' })],
      file,
      progress,
    );

    expect(count).toBe(2);
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.readFile(file);
    const sheet = workbook.getWorksheet('Products');
    expect(sheet.getRow(1).values.slice(1)).toEqual([
      'SKU', 'Name', 'Category', 'Unit', 'Unit price',
      'Status', 'Version', 'Created by', 'Created at (UTC)', 'Updated at (UTC)',
    ]);
    expect(sheet.getRow(3).values.slice(1, 7)).toEqual(['BOLT-002', 'Hex bolt M8', 'Hardware', 'EA', 3.1, 'APPROVED']);
    expect(sheet.getRow(2).getCell(9).value).toEqual(new Date('2026-01-01T00:00:00Z'));
    expect(progress).not.toHaveBeenCalled(); // reported every 5,000 rows
    fs.rmSync(file, { force: true });
  });
});
