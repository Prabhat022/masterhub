const ROLES = Object.freeze({
  ANALYST: 'ANALYST',
  REVIEWER: 'REVIEWER',
  ADMIN: 'ADMIN',
});

module.exports = { ROLES, ALL_ROLES: Object.values(ROLES) };
