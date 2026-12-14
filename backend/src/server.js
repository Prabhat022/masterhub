const config = require('./config');
const db = require('./db');
const { createApp } = require('./app');
const exportsService = require('./modules/exports/exports.service');

if (!config.jwt.secret) {
  console.error('JWT_SECRET is not set. Copy .env.example to .env and fill it in.');
  process.exit(1);
}

const server = createApp().listen(config.port, () => {
  console.log(`MasterHub API running on http://localhost:${config.port}/api`);
});

// Jobs that were running when the API last stopped can never finish: mark them failed.
exportsService.failInterruptedJobs().catch((err) => console.error('Could not tidy export jobs:', err));
// Old export files are removed every hour; their links then answer 410.
const tidyFiles = () => exportsService.deleteOldFiles().catch((err) => console.error(err));
tidyFiles();
setInterval(tidyFiles, 60 * 60 * 1000).unref();

function shutdown() {
  server.close(async () => {
    await db.pool.end();
    process.exit(0);
  });
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
