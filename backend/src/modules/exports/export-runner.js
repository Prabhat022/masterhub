const fs = require('fs');
const path = require('path');
const config = require('../../config');
const db = require('../../db');
const lock = require('../../lib/lock');
const { buildListQuery } = require('../records/list-query');
const { selectSql } = require('../records/record.service');
const { writeRecordsXlsx } = require('./xlsx-writer');

/**
 * Runs one export job in the background: counts the rows, streams them from MySQL into an
 * .xlsx file, reports progress on the job row, and marks it DONE or FAILED.
 * It never throws: failures are stored on the job. It always releases the user's lock.
 *
 * Runs in the API process. With more traffic this would move to a queue worker
 * (e.g. BullMQ on Redis) without changing the job table or the API.
 */
async function runExport({ def, jobId, query, lockKey }) {
  const fileName = `${jobId}.xlsx`;
  const filePath = path.join(config.exports.dir, fileName);
  try {
    // Same whitelisted WHERE / ORDER BY as the grid, without paging.
    const q = buildListQuery(def, query);
    const [{ total }] = await db.query(
      `SELECT COUNT(*) AS total FROM ${def.table} t ${q.whereSql}`,
      q.params,
    );
    await db.query(`UPDATE export_jobs SET status = 'RUNNING', row_count = ? WHERE id = ?`, [
      Number(total),
      jobId,
    ]);

    await fs.promises.mkdir(config.exports.dir, { recursive: true });
    const rows = db.stream(`${selectSql(def)} ${q.whereSql} ${q.orderBySql}`, q.params);
    const written = await writeRecordsXlsx(def, rows, filePath, (count) =>
      db.query('UPDATE export_jobs SET rows_written = ? WHERE id = ?', [count, jobId]),
    );

    await db.query(
      `UPDATE export_jobs
       SET status = 'DONE', row_count = ?, rows_written = ?, file_path = ?,
           finished_at = CURRENT_TIMESTAMP(6)
       WHERE id = ?`,
      [written, written, fileName, jobId],
    );
  } catch (err) {
    console.error(`Export ${jobId} failed:`, err);
    await fs.promises.rm(filePath, { force: true }).catch(() => {});
    await db
      .query(
        `UPDATE export_jobs SET status = 'FAILED', error = ?, finished_at = CURRENT_TIMESTAMP(6)
         WHERE id = ?`,
        ['The export failed. Please try again.', jobId],
      )
      .catch(() => {});
  } finally {
    await lock.release(lockKey, jobId);
  }
}

module.exports = { runExport };
