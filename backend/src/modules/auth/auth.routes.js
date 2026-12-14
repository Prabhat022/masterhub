const express = require('express');
const { validate } = require('../../utils/validate');
const usersService = require('../users/users.service');
const authService = require('./auth.service');

const loginRules = {
  email: { required: true, email: true, maxLength: 190 },
  password: { required: true, maxLength: 100, trim: false },
};

// Mounted before requireAuth in app.js.
const publicRouter = express.Router();

publicRouter.post('/login', async (req, res) => {
  const { email, password } = validate(req.body, loginRules);
  res.json(await authService.login(email, password));
});

// Mounted after requireAuth in app.js, so req.user is set.
const privateRouter = express.Router();

privateRouter.get('/me', async (req, res) => {
  res.json(await usersService.findById(req.user.id));
});

module.exports = { publicRouter, privateRouter };
