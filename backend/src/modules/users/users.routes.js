const express = require('express');
const { ALL_ROLES, ROLES } = require('../../constants/roles');
const { requireRole } = require('../../middleware/auth');
const { parseId, validate } = require('../../utils/validate');
const usersService = require('./users.service');

const createRules = {
  email: { required: true, email: true, maxLength: 190 },
  fullName: { required: true, minLength: 2, maxLength: 120 },
  role: { required: true, oneOf: ALL_ROLES },
  password: { required: true, minLength: 8, maxLength: 100, trim: false },
};

const updateRules = {
  fullName: { minLength: 2, maxLength: 120 },
  role: { oneOf: ALL_ROLES },
  isActive: { type: 'boolean' },
};

const router = express.Router();

// Every users route is Admin only.
router.use(requireRole(ROLES.ADMIN));

router.get('/', async (_req, res) => {
  res.json(await usersService.findAll());
});

router.post('/', async (req, res) => {
  const body = validate(req.body, createRules);
  res.status(201).json(await usersService.create(body));
});

router.patch('/:id', async (req, res) => {
  const id = parseId(req.params.id);
  const changes = validate(req.body, updateRules);
  res.json(await usersService.update(id, changes, req.user.id));
});

module.exports = router;
