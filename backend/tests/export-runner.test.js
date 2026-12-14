jest.mock('../src/db', () => ({ query: jest.fn(), stream: jest.fn(), pool: {} }));

const fs = require('fs');
const path = require('path');
const config = require('../src/config');
const db = require('../src/db');
const lock = require('../src/lib/lock');
const { runExport } = require('../src/modules/exports/export-runner');
const { products } = require('../src/modules/entities');
const { callsMatching, fakeTx, productRow } = require('./helpers');

const JOB_ID = '9b1e7c2a-0d4f-4e8a-8f3b-2a6c5d4e1f00';
const LOCK_KEY = 'export:user:7';
const filePath = path.join(config.exports.dir, `${JOB_ID}.xlsx`);

beforeEach(async () => {
  const fake = fakeTx([[/COUNT\(\*\)/, [{ total: 2 }]]]);
  db.query.mockReset().mockImplementation((sql, params) => fake.query(sql, params));
  db.stream.mockReset();
  await lock.acquire(LOCK_KEY, JOB_ID, 60);
});

afterAll(() => fs.rmSync(filePath, { force: true }));

it('streams the matching rows to a file and marks the job DONE', async () => {
  db.stream.mockReturnValue([productRow(), productRow({ id: 6, sku: 'BOLT-002' })]);

  await runExport({ def: products, jobId: JOB_ID, query: { status: 'DRAFT' }, lockKey: LOCK_KEY });

  const [streamSql, streamParams] = db.stream.mock.calls[0];
  expect(streamSql).toMatch(/WHERE t\.status IN \(\?\)/);
  expect(streamSql).not.toMatch(/LIMIT/);
  expect(streamParams).toEqual(['DRAFT']);

  expect(callsMatching(db.query, /status = 'RUNNING'/)[0].params).toEqual([2, JOB_ID]);
  expect(callsMatching(db.query, /status = 'DONE'/)[0].params).toEqual([2, 2, `${JOB_ID}.xlsx`, JOB_ID]);
  expect(fs.existsSync(filePath)).toBe(true);
  expect(await lock.holder(LOCK_KEY)).toBeNull();
});

it('marks the job FAILED, removes the partial file and frees the lock', async () => {
  db.stream.mockImplementation(() => {
    throw new Error('connection lost');
  });
  jest.spyOn(console, 'error').mockImplementation(() => {});

  await runExport({ def: products, jobId: JOB_ID, query: {}, lockKey: LOCK_KEY });

  expect(callsMatching(db.query, /status = 'FAILED'/)).toHaveLength(1);
  expect(fs.existsSync(filePath)).toBe(false);
  expect(await lock.holder(LOCK_KEY)).toBeNull();
});
