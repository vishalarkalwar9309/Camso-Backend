'use strict';

const prisma = require('../../config/database');
const ApiError = require('../utils/ApiError');

async function activeAdmin(actor) {
  if (!actor?.id || actor.is_guest) return null;
  const current = await prisma.adminUser.findUnique({
    where: { id: actor.id },
    select: { id: true, email: true, is_active: true, role: true },
  });
  return current?.is_active && current.role === actor.role ? current : null;
}

// After adminGuard: require a signed token and the current database role.
// The standard guard also supports development demo identities.
module.exports = (...roles) => async (req, res, next) => {
  const actor = req.admin;
  if (!actor?.id || req.headers.authorization?.startsWith('Bearer demo_mode_')) {
    throw ApiError.unauthorized('Signed administrator session required.');
  }
  const current = await activeAdmin(actor);
  if (!current || !roles.includes(current.role)) {
    throw ApiError.forbidden('Current administrator privileges required.');
  }
  req.admin = current;
  res.set('Cache-Control', 'private, no-store');
  next();
};
module.exports.activeAdmin = activeAdmin;
