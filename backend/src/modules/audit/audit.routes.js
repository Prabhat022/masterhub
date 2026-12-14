const express = require('express');
const { parseId, validate } = require('../../utils/validate');
const { ENTITIES, entityBySlug } = require('../entities');
const audit = require('./audit.service');

const router = express.Router();

/** GET /audit?entity=product&id=123 -> the record's full history, oldest first. */
router.get('/', async (req, res) => {
  const q = validate(req.query, {
    entity: { required: true, oneOf: ENTITIES.map((e) => e.slug) },
    id: { required: true },
  });
  res.json(await audit.listFor(entityBySlug(q.entity), parseId(q.id)));
});

module.exports = router;
