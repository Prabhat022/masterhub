// Applies every db/migrations/*.sql file that has not run yet, in file-name order.
// Applied files are recorded in schema_migrations, so running it again is safe.
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const config = require('../src/config');

const MIGRATIONS_DIR = path.join(__dirname, 'migrations');

async function main() {
  const conn = await mysql.createConnection({ ...config.db, multipleStatements: true });
  await conn.query("SET time_zone = '+00:00'");

  await conn.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      name       VARCHAR(200) NOT NULL PRIMARY KEY,
      applied_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)
    )`);

  const [rows] = await conn.query('SELECT name FROM schema_migrations');
  const applied = new Set(rows.map((row) => row.name));

  const files = fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((file) => file.endsWith('.sql'))
    .sort();

  let count = 0;
  for (const file of files) {
    if (applied.has(file)) continue;
    console.log(`apply  ${file}`);
    await conn.query(fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8'));
    await conn.query('INSERT INTO schema_migrations (name) VALUES (?)', [file]);
    count += 1;
  }

  console.log(count === 0 ? 'Database is up to date.' : `Applied ${count} migration(s).`);
  await conn.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
