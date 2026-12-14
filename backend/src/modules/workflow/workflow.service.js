const db = require('../../db');
const { ROLES } = require('../../constants/roles');
const { HttpError } = require('../../utils/http-error');
const approvals = require('../approvals/approvals.service');
const audit = require('../audit/audit.service');
const { entityByType } = require('../entities');
const notifications = require('../notifications/notifications.service');
const records = require('../records/record.service');
const { assertTransition } = require('./workflow.rules');

/**
 * Each workflow step runs in one transaction that:
 *   1. row-locks the record (and the approval request),
 *   2. checks the move is allowed (workflow.rules),
 *   3. updates the status,
 *   4. writes the audit row and the notifications.
 * Either all of it is saved or none of it.
 */

async function submit(def, id, actor) {
  await db.withTransaction(async (tx) => {
    const row = await records.lockForUpdate(tx, def, id);
    const next = assertTransition('SUBMIT', row.status);

    await tx.query(
      `UPDATE ${def.table} SET status = ?, version = version + 1, updated_by = ? WHERE id = ?`,
      [next, actor.id, id],
    );
    const approval = await tx.query(
      'INSERT INTO approval_requests (entity_type, entity_id, submitted_by) VALUES (?, ?, ?)',
      [def.entityType, id, actor.id],
    );
    await audit.writeInTx(tx, {
      def,
      entityId: id,
      action: 'SUBMIT',
      actorId: actor.id,
      before: { status: row.status },
      after: { status: next, approvalId: approval.insertId },
    });
    await notifications.notifyRoleInTx(tx, ROLES.REVIEWER, {
      type: 'SUBMITTED',
      message: `${def.label} ${row[def.codeColumn]} "${row[def.nameColumn]}" is waiting for your approval`,
      entityType: def.entityType,
      entityId: id,
    });
  });

  return records.getById(def, id);
}

/** action is 'APPROVE' or 'REJECT'. */
async function decide(approvalId, action, actor, comment) {
  await db.withTransaction(async (tx) => {
    const [approval] = await tx.query(
      'SELECT * FROM approval_requests WHERE id = ? FOR UPDATE',
      [approvalId],
    );
    if (!approval) throw new HttpError(404, `Approval ${approvalId} not found`);
    if (approval.status !== 'PENDING') {
      throw new HttpError(409, `Approval ${approvalId} is already ${approval.status}`);
    }
    if (approval.submitted_by === actor.id) {
      throw new HttpError(403, 'You cannot review your own submission');
    }

    const def = entityByType(approval.entity_type);
    const row = await records.lockForUpdate(tx, def, approval.entity_id);
    const next = assertTransition(action, row.status);

    await tx.query(
      `UPDATE ${def.table} SET status = ?, version = version + 1, updated_by = ? WHERE id = ?`,
      [next, actor.id, row.id],
    );
    await tx.query(
      `UPDATE approval_requests
       SET status = ?, decided_by = ?, decided_at = CURRENT_TIMESTAMP(6), comment = ?
       WHERE id = ?`,
      [next, actor.id, comment ?? null, approvalId],
    );
    await audit.writeInTx(tx, {
      def,
      entityId: row.id,
      action,
      actorId: actor.id,
      before: { status: row.status },
      after: comment ? { status: next, comment } : { status: next },
    });

    const verb = action === 'APPROVE' ? 'approved' : 'rejected';
    await notifications.notifyUserInTx(tx, approval.submitted_by, {
      type: next,
      message: `${def.label} ${row[def.codeColumn]} was ${verb}${comment ? `: ${comment}` : ''}`,
      entityType: def.entityType,
      entityId: row.id,
    });
  });

  return approvals.getById(approvalId);
}

module.exports = { submit, decide };
