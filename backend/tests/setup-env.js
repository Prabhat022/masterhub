// Runs before every test file, before any app code reads process.env.
process.env.JWT_SECRET = 'test-secret';
process.env.JWT_EXPIRES_IN_SECONDS = '3600';
// Tests never touch Redis: the lock falls back to memory.
process.env.REDIS_URL = '';
process.env.EXPORTS_DIR = require('path').join(require('os').tmpdir(), 'masterhub-test-exports');
