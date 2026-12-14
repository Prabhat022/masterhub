const express = require('express');
const { ROLES } = require('../../constants/roles');
const { requireRole } = require('../../middleware/auth');
const { parseId, validate } = require('../../utils/validate');
const workflow = require('../workflow/workflow.service');
const records = require('./record.service');

/**
 * The same five routes for every master entity:
 *   GET    /            list with paging, sort, filter (any signed-in user)
 *   GET    /:id         one record (any signed-in user)
 *   POST   /            create a draft (Analyst)
 *   PATCH  /:id         edit, body must include the version you loaded (Analyst)
 *   POST   /:id/submit  send for approval (Analyst)
 */
function createRecordRouter(def) {
  const router = express.Router();

  router.get('/', async (req, res) => {
    res.json(await records.list(def, req.query));
  });

  router.get('/:id', async (req, res) => {
    res.json(await records.getById(def, parseId(req.params.id)));
  });

  router.post('/', requireRole(ROLES.ANALYST), async (req, res) => {
    const data = validate(req.body, def.createRules);
    res.status(201).json(await records.create(def, data, req.user));
  });

  router.patch('/:id', requireRole(ROLES.ANALYST), async (req, res) => {
    const id = parseId(req.params.id);
    const changes = validate(req.body, def.updateRules);
    res.json(await records.update(def, id, changes, req.user));
  });

  router.post('/:id/submit', requireRole(ROLES.ANALYST), async (req, res) => {
    res.json(await workflow.submit(def, parseId(req.params.id), req.user));
  });

  return router;
}

module.exports = { createRecordRouter };
