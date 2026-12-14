const db = require('../../db');
const { HttpError } = require('../../utils/http-error');
const audit = require('../audit/audit.service');
const { assertTransition } = require('../workflow/workflow.rules');
const { buildListQuery } = require('./list-query');

/** Business fields + status in API shape. Also what the audit log stores. */
function snapshot(def, row) {
  const out = {};
  for (const [name, field] of Object.entries(def.fields)) {
    const value = row[field.column];
    out[name] = value == null ? null : field.toApi ? field.toApi(value) : value;
  }
  out.status = row.status;
  return out;
}

function toApiRecord(def, row) {
  return {
    id: row.id,
    ...snapshot(def, row),
    version: row.version,
    createdBy: row.created_by,
    createdByName: row.created_by_name,
    updatedBy: row.updated_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function selectSql(def) {
  return `SELECT t.*, cu.full_name AS created_by_name
          FROM ${def.table} t
          JOIN users cu ON cu.id = t.created_by`;
}

async function list(def, query) {
  const q = buildListQuery(def, query);
  // limit/offset are integers parsed by buildListQuery, so they are safe to inline
  // (mysql2 prepared statements do not accept ? for LIMIT on MySQL 8).
  const [rows, countRows] = await Promise.all([
    db.query(
      `${selectSql(def)} ${q.whereSql} ${q.orderBySql} LIMIT ${q.limit} OFFSET ${q.offset}`,
      q.params,
    ),
    db.query(`SELECT COUNT(*) AS total FROM ${def.table} t ${q.whereSql}`, q.params),
  ]);
  return {
    rows: rows.map((row) => toApiRecord(def, row)),
    total: Number(countRows[0].total),
    limit: q.limit,
    offset: q.offset,
  };
}

async function getById(def, id) {
  const rows = await db.query(`${selectSql(def)} WHERE t.id = ?`, [id]);
  if (!rows[0]) throw new HttpError(404, `${def.label} ${id} not found`);
  return toApiRecord(def, rows[0]);
}

/** Loads and row-locks a record inside a transaction, so no one else changes it meanwhile. */
async function lockForUpdate(tx, def, id) {
  const rows = await tx.query(`SELECT * FROM ${def.table} WHERE id = ? FOR UPDATE`, [id]);
  if (!rows[0]) throw new HttpError(404, `${def.label} ${id} not found`);
  return rows[0];
}

async function create(def, data, actor) {
  const names = Object.keys(data);
  const columns = names.map((name) => def.fields[name].column);

  const id = await db.withTransaction(async (tx) => {
    let result;
    try {
      result = await tx.query(
        `INSERT INTO ${def.table} (${columns.join(', ')}, created_by)
         VALUES (${columns.map(() => '?').join(', ')}, ?)`,
        [...names.map((name) => data[name]), actor.id],
      );
    } catch (err) {
      if (err.code === 'ER_DUP_ENTRY') {
        throw new HttpError(409, `${def.label} ${data[def.codeField]} already exists`);
      }
      throw err;
    }

    const row = await lockForUpdate(tx, def, result.insertId);
    await audit.writeInTx(tx, {
      def,
      entityId: row.id,
      action: 'CREATE',
      actorId: actor.id,
      before: null,
      after: snapshot(def, row),
    });
    return row.id;
  });

  return getById(def, id);
}

async function update(def, id, changes, actor) {
  const { version, ...fields } = changes;

  await db.withTransaction(async (tx) => {
    const row = await lockForUpdate(tx, def, id);
    if (row.version !== version) {
      throw new HttpError(
        409,
        `${def.label} ${id} was changed by someone else. Reload it and try again.`,
      );
    }
    const next = assertTransition('EDIT', row.status);

    const before = snapshot(def, row);
    const changed = Object.keys(fields).filter((name) => fields[name] !== before[name]);
    if (changed.length === 0) return; // nothing to save

    const sets = changed.map((name) => `${def.fields[name].column} = ?`);
    await tx.query(
      `UPDATE ${def.table}
       SET ${sets.join(', ')}, status = ?, version = version + 1, updated_by = ?
       WHERE id = ?`,
      [...changed.map((name) => fields[name]), next, actor.id, id],
    );

    // Store only what changed, so the audit view can show "field: old -> new".
    const auditBefore = {};
    const auditAfter = {};
    for (const name of changed) {
      auditBefore[name] = before[name];
      auditAfter[name] = fields[name];
    }
    if (next !== row.status) {
      auditBefore.status = row.status;
      auditAfter.status = next;
    }
    await audit.writeInTx(tx, {
      def,
      entityId: id,
      action: 'UPDATE',
      actorId: actor.id,
      before: auditBefore,
      after: auditAfter,
    });
  });

  return getById(def, id);
}

module.exports = { snapshot, toApiRecord, selectSql, list, getById, lockForUpdate, create, update };
