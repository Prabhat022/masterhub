const bcrypt = require('bcryptjs');
const db = require('../../db');
const { ROLES } = require('../../constants/roles');
const { HttpError } = require('../../utils/http-error');

const BCRYPT_ROUNDS = 10;
const PUBLIC_COLUMNS = 'id, email, full_name, role, is_active, created_at';

function normalizeEmail(email) {
  return email.trim().toLowerCase();
}

/** The user shape the API returns. Never includes the password hash. */
function toPublicUser(row) {
  return {
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    role: row.role,
    isActive: Boolean(row.is_active),
    createdAt: row.created_at,
  };
}

/** The only query that reads password_hash. Used by login. */
async function findByEmailWithPassword(email) {
  const rows = await db.query(
    `SELECT ${PUBLIC_COLUMNS}, password_hash FROM users WHERE email = ?`,
    [normalizeEmail(email)],
  );
  return rows[0] ?? null;
}

async function findById(id) {
  const rows = await db.query(`SELECT ${PUBLIC_COLUMNS} FROM users WHERE id = ?`, [id]);
  if (!rows[0]) throw new HttpError(404, `User ${id} not found`);
  return toPublicUser(rows[0]);
}

async function findAll() {
  const rows = await db.query(`SELECT ${PUBLIC_COLUMNS} FROM users ORDER BY id`);
  return rows.map(toPublicUser);
}

async function create({ email, fullName, role, password }) {
  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  try {
    const result = await db.query(
      'INSERT INTO users (email, password_hash, full_name, role) VALUES (?, ?, ?, ?)',
      [normalizeEmail(email), passwordHash, fullName, role],
    );
    return findById(result.insertId);
  } catch (err) {
    // The unique key on email is the real check, so two requests at once cannot both succeed.
    if (err.code === 'ER_DUP_ENTRY') throw new HttpError(409, 'Email is already in use');
    throw err;
  }
}

async function update(id, changes, actorId) {
  const user = await findById(id);

  // Stop an admin from locking themselves (and possibly everyone) out.
  const demotesSelf = changes.role !== undefined && changes.role !== ROLES.ADMIN;
  if (id === actorId && (demotesSelf || changes.isActive === false)) {
    throw new HttpError(400, 'You cannot remove your own admin role or deactivate yourself');
  }

  const sets = [];
  const params = [];
  if (changes.fullName !== undefined) {
    sets.push('full_name = ?');
    params.push(changes.fullName);
  }
  if (changes.role !== undefined) {
    sets.push('role = ?');
    params.push(changes.role);
  }
  if (changes.isActive !== undefined) {
    sets.push('is_active = ?');
    params.push(changes.isActive ? 1 : 0);
  }
  if (sets.length === 0) return user;

  await db.query(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`, [...params, id]);
  return findById(id);
}

module.exports = {
  normalizeEmail,
  toPublicUser,
  findByEmailWithPassword,
  findById,
  findAll,
  create,
  update,
};
