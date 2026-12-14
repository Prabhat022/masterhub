const db = require('../../db');
const { HttpError } = require('../../utils/http-error');

const MAX_MESSAGE = 300;
const LIST_LIMIT = 50;

function truncate(text, max = MAX_MESSAGE) {
  return text.length <= max ? text : `${text.slice(0, max - 1)}…`;
}

/** Notifies one user, inside the transaction of the change that caused it. */
async function notifyUserInTx(tx, userId, { type, message, entityType, entityId }) {
  await tx.query(
    `INSERT INTO notifications (user_id, type, message, entity_type, entity_id)
     VALUES (?, ?, ?, ?, ?)`,
    [userId, type, truncate(message), entityType ?? null, entityId ?? null],
  );
}

/** Notifies every active user with a role (e.g. all reviewers) in one INSERT ... SELECT. */
async function notifyRoleInTx(tx, role, { type, message, entityType, entityId }) {
  await tx.query(
    `INSERT INTO notifications (user_id, type, message, entity_type, entity_id)
     SELECT id, ?, ?, ?, ? FROM users WHERE role = ? AND is_active = 1`,
    [type, truncate(message), entityType ?? null, entityId ?? null, role],
  );
}

function toApi(row) {
  return {
    id: row.id,
    type: row.type,
    message: row.message,
    entityType: row.entity_type,
    entityId: row.entity_id,
    isRead: Boolean(row.is_read),
    createdAt: row.created_at,
  };
}

async function listForUser(userId, { unreadOnly = false } = {}) {
  const [rows, countRows] = await Promise.all([
    db.query(
      `SELECT id, type, message, entity_type, entity_id, is_read, created_at
       FROM notifications
       WHERE user_id = ? ${unreadOnly ? 'AND is_read = 0' : ''}
       ORDER BY created_at DESC, id DESC
       LIMIT ${LIST_LIMIT}`,
      [userId],
    ),
    db.query('SELECT COUNT(*) AS unread FROM notifications WHERE user_id = ? AND is_read = 0', [
      userId,
    ]),
  ]);
  return { unreadCount: Number(countRows[0].unread), items: rows.map(toApi) };
}

async function markRead(userId, id) {
  // user_id in the WHERE means you can only mark your own notifications.
  const result = await db.query('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?', [
    id,
    userId,
  ]);
  if (result.affectedRows === 0) throw new HttpError(404, `Notification ${id} not found`);
}

async function markAllRead(userId) {
  const result = await db.query(
    'UPDATE notifications SET is_read = 1 WHERE user_id = ? AND is_read = 0',
    [userId],
  );
  return { updated: result.affectedRows };
}

module.exports = { truncate, notifyUserInTx, notifyRoleInTx, listForUser, markRead, markAllRead };
