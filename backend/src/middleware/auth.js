const jwt = require('jsonwebtoken');
const config = require('../config');
const { HttpError } = require('../utils/http-error');

/** Checks the bearer token and puts { id, email, role } on req.user. */
function requireAuth(req, _res, next) {
  const [scheme, token] = (req.headers.authorization ?? '').split(' ');
  if (scheme !== 'Bearer' || !token) {
    throw new HttpError(401, 'Missing bearer token');
  }

  let payload;
  try {
    payload = jwt.verify(token, config.jwt.secret);
  } catch {
    throw new HttpError(401, 'Invalid or expired token');
  }

  req.user = { id: Number(payload.sub), email: payload.email, role: payload.role };
  next();
}

/**
 * Allows only the listed roles. There is no role hierarchy:
 * list every role that may call the route (Admin is not a super-reviewer).
 */
function requireRole(...roles) {
  return (req, _res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      throw new HttpError(403, 'You do not have permission for this action');
    }
    next();
  };
}

module.exports = { requireAuth, requireRole };
