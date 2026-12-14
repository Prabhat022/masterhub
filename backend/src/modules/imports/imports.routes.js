const express = require('express');
const config = require('../../config');
const { ROLES } = require('../../constants/roles');
const { requireRole } = require('../../middleware/auth');
const { HttpError } = require('../../utils/http-error');
const { entityByPath } = require('../entities');
const importsService = require('./imports.service');
const { buildTemplate } = require('./xlsx-reader');

const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

// The file is the raw request body, so no multipart library is needed.
const readFile = express.raw({
  type: [XLSX_TYPE, 'application/octet-stream'],
  limit: `${config.imports.maxFileMb}mb`,
});

function entityFrom(req) {
  const def = entityByPath(req.params.entity);
  if (!def) throw new HttpError(404, `Cannot import "${req.params.entity}"`);
  return def;
}

function fileFrom(req) {
  if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
    throw new HttpError(
      400,
      'Send the .xlsx file as the request body with Content-Type application/octet-stream',
    );
  }
  return req.body;
}

/**
 *   GET  /imports/products/template   empty template with an example row and the rules
 *   POST /imports/products/check      dry run: row-by-row report, nothing saved
 *   POST /imports/products            import as drafts, all or nothing (422 + report on errors)
 */
const router = express.Router();

router.get('/:entity/template', async (req, res) => {
  const def = entityFrom(req);
  const buffer = await buildTemplate(def);
  res.attachment(`${def.path}-import-template.xlsx`);
  res.type(XLSX_TYPE);
  res.send(Buffer.from(buffer));
});

router.post('/:entity/check', requireRole(ROLES.ANALYST), readFile, async (req, res) => {
  res.json(await importsService.check(entityFrom(req), fileFrom(req)));
});

router.post('/:entity', requireRole(ROLES.ANALYST), readFile, async (req, res) => {
  const def = entityFrom(req);
  const result = await importsService.commit(def, fileFrom(req), req.user);
  if (result.imported === 0) {
    return res.status(422).json({
      message: `${result.errorRows} ${result.errorRows === 1 ? 'row needs' : 'rows need'} fixing. Nothing was imported.`,
      ...result,
    });
  }
  res.status(201).json(result);
});

module.exports = router;
