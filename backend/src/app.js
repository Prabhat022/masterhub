const cors = require('cors');
const express = require('express');
const config = require('./config');
const { requireAuth } = require('./middleware/auth');
const { errorHandler, notFound } = require('./middleware/error-handler');
const approvalsRoutes = require('./modules/approvals/approvals.routes');
const auditRoutes = require('./modules/audit/audit.routes');
const authRoutes = require('./modules/auth/auth.routes');
const { products, vendors } = require('./modules/entities');
const exportRoutes = require('./modules/exports/exports.routes');
const importRoutes = require('./modules/imports/imports.routes');
const notificationsRoutes = require('./modules/notifications/notifications.routes');
const { createRecordRouter } = require('./modules/records/record.routes');
const usersRoutes = require('./modules/users/users.routes');

function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(cors({ origin: config.corsOrigin }));
  app.use(express.json({ limit: '1mb' }));

  const api = express.Router();

  // Public routes: only these work without a token.
  api.get('/health', (_req, res) => res.json({ status: 'ok' }));
  api.use('/auth', authRoutes.publicRouter);
  // Export downloads are opened as plain links, so they carry a short-lived signed token
  // in the URL instead of the bearer header. The handler checks that token itself.
  api.get('/exports/:id/file', exportRoutes.downloadFile);

  // Every route added below this line needs a valid token, so new routes are protected by default.
  api.use(requireAuth);
  api.use('/auth', authRoutes.privateRouter);
  api.use('/users', usersRoutes);
  api.use('/products', createRecordRouter(products));
  api.use('/vendors', createRecordRouter(vendors));
  api.use('/approvals', approvalsRoutes);
  api.use('/audit', auditRoutes);
  api.use('/notifications', notificationsRoutes);
  api.use('/exports', exportRoutes.router);
  api.use('/imports', importRoutes);

  app.use('/api', api);
  app.use(notFound);
  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
