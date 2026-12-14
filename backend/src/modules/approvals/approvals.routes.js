const express = require('express');
const { ROLES } = require('../../constants/roles');
const { requireRole } = require('../../middleware/auth');
const { HttpError } = require('../../utils/http-error');
const { parseId, validate } = require('../../utils/validate');
const { ENTITIES } = require('../entities');
const workflow = require('../workflow/workflow.service');
const approvals = require('./approvals.service');

const listRules = {
  status: { uppercase: true, oneOf: [...approvals.STATUSES, 'ALL'] },
  entityType: { uppercase: true, oneOf: ENTITIES.map((e) => e.entityType) },
  mine: { oneOf: ['true', 'false'] },
  limit: { pattern: /^\d{1,3}$/, patternMessage: 'must be a whole number up to 200' },
  offset: { pattern: /^\d+$/, patternMessage: 'must be a whole number' },
};

const router = express.Router();

/**
 * GET /approvals?status=PENDING&entityType=PRODUCT&mine=true&limit=50&offset=0
 * Any signed-in user can read; mine=true shows only requests you submitted.
 */
router.get('/', async (req, res) => {
  const q = validate(req.query, listRules);
  const limit = q.limit ? Number(q.limit) : 50;
  if (limit < 1 || limit > 200) throw new HttpError(400, 'limit must be between 1 and 200');

  res.json(
    await approvals.list({
      status: q.status ?? 'PENDING',
      entityType: q.entityType,
      submittedBy: q.mine === 'true' ? req.user.id : undefined,
      limit,
      offset: q.offset ? Number(q.offset) : 0,
    }),
  );
});

router.get('/:id', async (req, res) => {
  res.json(await approvals.getById(parseId(req.params.id)));
});

router.post('/:id/approve', requireRole(ROLES.REVIEWER), async (req, res) => {
  const { comment } = validate(req.body, { comment: { maxLength: 500 } });
  res.json(await workflow.decide(parseId(req.params.id), 'APPROVE', req.user, comment));
});

router.post('/:id/reject', requireRole(ROLES.REVIEWER), async (req, res) => {
  // A rejection must say why, so the analyst knows what to fix.
  const { comment } = validate(req.body, {
    comment: { required: true, minLength: 3, maxLength: 500 },
  });
  res.json(await workflow.decide(parseId(req.params.id), 'REJECT', req.user, comment));
});

module.exports = router;
