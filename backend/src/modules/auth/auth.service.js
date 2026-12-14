const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const config = require('../../config');
const { HttpError } = require('../../utils/http-error');
const usersService = require('../users/users.service');

// Compared against when the email is unknown, so both failure paths take about as long.
const DUMMY_HASH = bcrypt.hashSync('masterhub-timing-dummy', 10);

async function login(email, password) {
  const user = await usersService.findByEmailWithPassword(email);
  const passwordOk = await bcrypt.compare(password, user ? user.password_hash : DUMMY_HASH);

  if (!user || !passwordOk || !user.is_active) {
    // Same message for every case so the API does not reveal which emails exist.
    throw new HttpError(401, 'Invalid email or password');
  }

  const accessToken = jwt.sign({ email: user.email, role: user.role }, config.jwt.secret, {
    subject: String(user.id),
    expiresIn: config.jwt.expiresInSeconds,
  });

  return { accessToken, user: usersService.toPublicUser(user) };
}

module.exports = { login };
