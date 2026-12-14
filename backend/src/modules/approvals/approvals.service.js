const db = require('../../db');
const { HttpError } = require('../../utils/http-error');
const { ENTITIES } = require('../entities');

const STATUSES = ['PENDING', 'APPROVED', 'REJECTED'];

// One LEFT JOIN per entity table, so the list can show each record's code and name.
// Built from the entity definitions, so a new entity needs no change here.
function selectSql() {
  const joins = ENTITIES.map(
    (def) =>
      `LEFT JOIN ${def.table} e_${def.slug}
         ON ar.entity_type = '${def.entityType}' AND e_${def.slug}.id = ar.entity_id`,
  ).join('\n');
  const code = ENTITIES.map((def) => `e_${def.slug}.${def.codeColumn}`).join(', ');
  const name = ENTITIES.map((def) => `e_${def.slug}.${def.nameColumn}`).join(', ');

  return `SELECT ar.id, ar.entity_type, ar.entity_id, ar.status, ar.comment,
                 ar.submitted_by, su.full_name AS submitted_by_name, ar.submitted_at,
                 ar.decided_by, du.full_name AS decided_by_name, ar.decided_at,
                 COALESCE(${code}) AS record_code, COALESCE(${name}) AS record_name
          FROM approval_requests ar
          JOIN users su ON su.id = ar.submitted_by
          LEFT JOIN users du ON du.id = ar.decided_by
          ${joins}`;
}

function toApi(row) {
  return {
    id: row.id,
    entityType: row.entity_type,
    entityId: row.entity_id,
    recordCode: row.record_code,
    recordName: row.record_name,
    status: row.status,
    comment: row.comment,
    submittedBy: { id: row.submitted_by, name: row.submitted_by_name },
    submittedAt: row.submitted_at,
    decidedBy: row.decided_by ? { id: row.decided_by, name: row.decided_by_name } : null,
    decidedAt: row.decided_at,
  };
}

/**
 * filters: { status: 'PENDING' (default) | 'APPROVED' | 'REJECTED' | 'ALL',
 *            entityType?: 'PRODUCT' | 'VENDOR', submittedBy?: userId, limit, offset }
 */
async function list({ status = 'PENDING', entityType, submittedBy, limit = 50, offset = 0 } = {}) {
  const where = [];
  const params = [];
  if (status !== 'ALL') {
    where.push('ar.status = ?');
    params.push(status);
  }
  if (entityType) {
    where.push('ar.entity_type = ?');
    params.push(entityType);
  }
  if (submittedBy) {
    where.push('ar.submitted_by = ?');
    params.push(submittedBy);
  }
  const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';

  const [rows, countRows] = await Promise.all([
    db.query(
      `${selectSql()} ${whereSql} ORDER BY ar.submitted_at DESC, ar.id DESC LIMIT ${limit} OFFSET ${offset}`,
      params,
    ),
    db.query(`SELECT COUNT(*) AS total FROM approval_requests ar ${whereSql}`, params),
  ]);
  return { rows: rows.map(toApi), total: Number(countRows[0].total), limit, offset };
}

async function getById(id) {
  const rows = await db.query(`${selectSql()} WHERE ar.id = ?`, [id]);
  if (!rows[0]) throw new HttpError(404, `Approval ${id} not found`);
  return toApi(rows[0]);
}

module.exports = { STATUSES, list, getById };
