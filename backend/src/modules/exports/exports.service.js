const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const jwt = require('jsonwebtoken');
const config = require('../../config');
const db = require('../../db');
const lock = require('../../lib/lock');
const { HttpError } = require('../../utils/http-error');
const { entityByType } = require('../entities');
const { buildListQuery } = require('../records/list-query');
const runner = require('./export-runner');

const LOCK_TTL_SECONDS = 15 * 60;
const FILE_TOKEN_SECONDS = 5 * 60;
const ACTIVE_STATUSES = ['QUEUED', 'RUNNING'];

const lockKey = (userId) => `export:user:${userId}`;

// Download links are signed with a key derived from the JWT secret, so a download token can
// never be used as a login token and a login token cannot open a file.
const fileTokenKey = () => `${config.jwt.secret}:export-file`;

function downloadName(row) {
  const def = entityByType(row.entity_type);
  const day = new Date(row.created_at).toISOString().slice(0, 10);
  return `${def.path}-${day}.xlsx`;
}

function toApiJob(row) {
  const job = {
    id: row.id,
    entityType: row.entity_type,
    status: row.status,
    totalRows: row.row_count,
    rowsWritten: row.rows_written,
    error: row.error,
    createdAt: row.created_at,
    finishedAt: row.finished_at,
  };
  if (row.status === 'DONE') {
    const token = jwt.sign({ jobId: row.id }, fileTokenKey(), {
      subject: String(row.requested_by),
      expiresIn: FILE_TOKEN_SECONDS,
    });
    job.fileName = downloadName(row);
    // Relative to the API base URL. Works as a plain link: no Authorization header needed.
    job.downloadPath = `/exports/${row.id}/file?token=${encodeURIComponent(token)}`;
  }
  return job;
}

/** Keeps only grid filters (strings), and checks them with the same rules as the grid. */
function pickFilters(def, filters) {
  if (filters === undefined || filters === null) return {};
  if (typeof filters !== 'object' || Array.isArray(filters)) {
    throw new HttpError(400, 'filters must be an object');
  }
  const query = {};
  for (const [key, value] of Object.entries(filters)) {
    if (key === 'limit' || key === 'offset') continue;
    if (typeof value !== 'string' && typeof value !== 'number') {
      throw new HttpError(400, `filters.${key} must be text`);
    }
    query[key] = String(value);
  }
  buildListQuery(def, query); // 400 for an unknown sort field, before anything is queued
  return query;
}

/** Takes the user's export lock, freeing it first if it was left by a job that already ended. */
async function takeLock(userId, jobId) {
  const key = lockKey(userId);
  if (await lock.acquire(key, jobId, LOCK_TTL_SECONDS)) return key;

  const holderId = await lock.holder(key);
  if (holderId) {
    const rows = await db.query('SELECT status FROM export_jobs WHERE id = ?', [holderId]);
    if (rows[0] && ACTIVE_STATUSES.includes(rows[0].status)) {
      throw new HttpError(409, 'You already have an export running. Wait for it to finish.');
    }
    await lock.release(key, holderId);
  }
  if (await lock.acquire(key, jobId, LOCK_TTL_SECONDS)) return key;
  throw new HttpError(409, 'You already have an export running. Wait for it to finish.');
}

/** Queues an export of everything matching the grid's filters and starts it in the background. */
async function start(def, filters, user) {
  const query = pickFilters(def, filters);
  const id = crypto.randomUUID();
  const key = await takeLock(user.id, id);

  try {
    await db.query(
      `INSERT INTO export_jobs (id, entity_type, status, requested_by, filters)
       VALUES (?, ?, 'QUEUED', ?, ?)`,
      [id, def.entityType, user.id, JSON.stringify(query)],
    );
  } catch (err) {
    await lock.release(key, id);
    throw err;
  }

  setImmediate(() => runner.runExport({ def, jobId: id, query, lockKey: key }));
  return get(id, user);
}

/** A user only ever sees their own export jobs. */
async function get(id, user) {
  const rows = await db.query('SELECT * FROM export_jobs WHERE id = ? AND requested_by = ?', [
    id,
    user.id,
  ]);
  if (!rows[0]) throw new HttpError(404, 'Export not found');
  return toApiJob(rows[0]);
}

/** Checks a download link and returns the file to send. */
async function fileFor(id, token) {
  let payload;
  try {
    payload = jwt.verify(String(token ?? ''), fileTokenKey());
  } catch {
    throw new HttpError(401, 'This download link is invalid or has expired. Open it again from the app.');
  }
  if (payload.jobId !== id) throw new HttpError(401, 'This download link is not for this export');

  const rows = await db.query(
    `SELECT * FROM export_jobs WHERE id = ? AND requested_by = ? AND status = 'DONE'`,
    [id, Number(payload.sub)],
  );
  if (!rows[0]?.file_path) throw new HttpError(404, 'Export not found');

  const filePath = path.join(config.exports.dir, path.basename(rows[0].file_path));
  if (!fs.existsSync(filePath)) {
    throw new HttpError(410, 'This export file has been removed. Start a new export.');
  }
  return { filePath, fileName: downloadName(rows[0]) };
}

/** On start-up: jobs that were running when the server stopped will never finish. */
async function failInterruptedJobs() {
  await db.query(
    `UPDATE export_jobs
     SET status = 'FAILED', error = 'The server restarted during the export. Please start it again.',
         finished_at = CURRENT_TIMESTAMP(6)
     WHERE status IN ('QUEUED', 'RUNNING')`,
  );
}

/** Deletes export files older than EXPORT_KEEP_HOURS. Their download links then answer 410. */
async function deleteOldFiles(now = Date.now()) {
  const maxAgeMs = config.exports.keepHours * 60 * 60 * 1000;
  let names;
  try {
    names = await fs.promises.readdir(config.exports.dir);
  } catch {
    return 0; // folder not created yet
  }
  let deleted = 0;
  for (const name of names.filter((n) => n.endsWith('.xlsx'))) {
    const filePath = path.join(config.exports.dir, name);
    const { mtimeMs } = await fs.promises.stat(filePath);
    if (now - mtimeMs > maxAgeMs) {
      await fs.promises.rm(filePath, { force: true });
      deleted += 1;
    }
  }
  return deleted;
}

module.exports = { start, get, fileFor, failInterruptedJobs, deleteOldFiles };
