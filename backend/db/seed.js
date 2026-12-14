// Creates the fake demo accounts. Safe to run more than once: existing emails are skipped.
const bcrypt = require('bcryptjs');
const mysql = require('mysql2/promise');
const config = require('../src/config');

const DEMO_USERS = [
  { email: 'admin@example.com', fullName: 'Demo Admin', role: 'ADMIN' },
  { email: 'analyst@example.com', fullName: 'Demo Analyst', role: 'ANALYST' },
  { email: 'reviewer@example.com', fullName: 'Demo Reviewer', role: 'REVIEWER' },
];

async function main() {
  const conn = await mysql.createConnection(config.db);
  await conn.query("SET time_zone = '+00:00'"); // timestamps in UTC, like the API
  const passwordHash = await bcrypt.hash(process.env.SEED_DEMO_PASSWORD ?? 'Demo@1234', 10);

  for (const user of DEMO_USERS) {
    const [existing] = await conn.execute('SELECT id FROM users WHERE email = ?', [user.email]);
    if (existing.length > 0) {
      console.log(`skip   ${user.email} (exists)`);
      continue;
    }
    await conn.execute(
      'INSERT INTO users (email, password_hash, full_name, role) VALUES (?, ?, ?, ?)',
      [user.email, passwordHash, user.fullName, user.role],
    );
    console.log(`create ${user.email} (${user.role})`);
  }

  await conn.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
