const db = require('../../db');

/**
 * Writes one audit row. Always called with the transaction of the change itself,
 * so the change and its audit entry are committed (or rolled back) together.
 */
async function writeInTx(tx, { def, entityId, action, actorId, before, after }) {
  await tx.query(
    `INSERT INTO audit_logs (entity_type, entity_id, action, actor_id, before_data, after_data)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      def.entityType,
      entityId,
      action,
      actorId,
      before ? JSON.stringify(before) : null,
      after ? JSON.stringify(after) : null,
    ],
  );
}

/** Writes many audit rows in one INSERT (used by Excel imports). */
async function writeManyInTx(tx, entries) {
  if (entries.length === 0) return;
  await tx.query(
    `INSERT INTO audit_logs (entity_type, entity_id, action, actor_id, before_data, after_data)
     VALUES ${entries.map(() => '(?, ?, ?, ?, ?, ?)').join(', ')}`,
    entries.flatMap(({ def, entityId, action, actorId, before, after }) => [
      def.entityType,
      entityId,
      action,
      actorId,
      before ? JSON.stringify(before) : null,
      after ? JSON.stringify(after) : null,
    ]),
  );
}

async function listFor(def, entityId) {
  const rows = await db.query(
    `SELECT a.id, a.action, a.actor_id, u.full_name AS actor_name,
            a.before_data, a.after_data, a.created_at
     FROM audit_logs a
     JOIN users u ON u.id = a.actor_id
     WHERE a.entity_type = ? AND a.entity_id = ?
     ORDER BY a.created_at, a.id`,
    [def.entityType, entityId],
  );
  return rows.map((row) => ({
    id: row.id,
    action: row.action,
    actor: { id: row.actor_id, name: row.actor_name },
    before: parseJson(row.before_data),
    after: parseJson(row.after_data),
    createdAt: row.created_at,
  }));
}

// mysql2 already parses JSON columns; this also copes with drivers that return text.
function parseJson(value) {
  if (value == null) return null;
  return typeof value === 'string' ? JSON.parse(value) : value;
}

module.exports = { writeInTx, writeManyInTx, listFor };
