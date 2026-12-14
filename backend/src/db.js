const mysql = require('mysql2/promise');
const config = require('./config');

const pool = mysql.createPool({
  ...config.db,
  waitForConnections: true,
  connectionLimit: 10,
  timezone: 'Z',
});

// Store and read every timestamp in UTC. Without this, CURRENT_TIMESTAMP uses the MySQL
// server's local time zone while mysql2 reads it as UTC, so times come back shifted
// (e.g. +5:30 on a server set to IST).
pool.pool.on('connection', (conn) => {
  conn.query("SET time_zone = '+00:00'");
});

/** Runs one parameterized query and returns the rows (or the result for INSERT/UPDATE). */
async function query(sql, params = []) {
  const [rows] = await pool.execute(sql, params);
  return rows;
}

/**
 * Runs fn(tx) inside a transaction: commit if it resolves, roll back if it throws.
 * tx.query has the same shape as query() above, but runs on the transaction's connection.
 * Used so a record change, its audit_logs row and its notifications are saved together.
 */
async function withTransaction(fn) {
  const conn = await pool.getConnection();
  const tx = {
    async query(sql, params = []) {
      const [rows] = await conn.execute(sql, params);
      return rows;
    },
  };
  try {
    await conn.beginTransaction();
    const result = await fn(tx);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

/**
 * Streams the rows of a SELECT one by one instead of loading them all, for exports.
 * Use it with `for await (const row of db.stream(sql, params))`; the connection goes back
 * to the pool when the stream ends.
 */
function stream(sql, params = []) {
  return pool.pool.query(sql, params).stream({ highWaterMark: 500 });
}

module.exports = { pool, query, withTransaction, stream };
