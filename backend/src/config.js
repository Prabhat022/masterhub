const path = require('path');
require('dotenv').config();

const env = process.env;

module.exports = {
  port: Number(env.PORT ?? 3000),
  corsOrigin: (env.CORS_ORIGIN ?? 'http://localhost:4200').split(','),
  db: {
    host: env.DB_HOST ?? 'localhost',
    port: Number(env.DB_PORT ?? 3306),
    user: env.DB_USER ?? 'masterhub',
    password: env.DB_PASSWORD ?? 'masterhub',
    database: env.DB_NAME ?? 'masterhub',
  },
  jwt: {
    secret: env.JWT_SECRET,
    expiresInSeconds: Number(env.JWT_EXPIRES_IN_SECONDS ?? 28800),
  },
  // Optional. Without it (or if it cannot be reached) export locks are kept in memory,
  // which is fine while there is a single API process.
  redisUrl: env.REDIS_URL ?? '',
  exports: {
    dir: path.resolve(env.EXPORTS_DIR ?? path.join(__dirname, '..', 'exports')),
    keepHours: Number(env.EXPORT_KEEP_HOURS ?? 24),
  },
  imports: {
    maxRows: Number(env.IMPORT_MAX_ROWS ?? 5000),
    maxFileMb: Number(env.IMPORT_MAX_FILE_MB ?? 10),
  },
};
