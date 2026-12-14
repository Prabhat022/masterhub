const express = require('express');
const { HttpError } = require('../../utils/http-error');
const { entityByPath } = require('../entities');
const exportsService = require('./exports.service');

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function parseJobId(raw) {
  if (!UUID_RE.test(String(raw))) throw new HttpError(400, 'Invalid export id');
  return String(raw).toLowerCase();
}

/**
 *   POST /exports/products   { filters: { search, status, sort, name, ... } }  -> 202 job
 *   GET  /exports/:id        job status and progress; a download link once it is DONE
 * Any signed-in user can export what they can see in the grid.
 */
const router = express.Router();

router.post('/:entity', async (req, res) => {
  const def = entityByPath(req.params.entity);
  if (!def) throw new HttpError(404, `Cannot export "${req.params.entity}"`);
  res.status(202).json(await exportsService.start(def, req.body?.filters, req.user));
});

router.get('/:id', async (req, res) => {
  res.json(await exportsService.get(parseJobId(req.params.id), req.user));
});

/**
 * GET /exports/:id/file?token=...
 * Mounted before requireAuth on purpose: the browser opens it as a normal link, so it cannot
 * send the bearer header. The short-lived signed token in the link is checked instead.
 */
async function downloadFile(req, res) {
  const { filePath, fileName } = await exportsService.fileFor(
    parseJobId(req.params.id),
    req.query.token,
  );
  res.set('Cache-Control', 'no-store');
  res.download(filePath, fileName);
}

module.exports = { router, downloadFile };
