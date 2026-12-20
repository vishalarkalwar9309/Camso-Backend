'use strict';

const prisma = require('../../config/database');
const ApiError = require('../utils/ApiError');

/**
 * Verifies that the authenticated business caller is currently ACTIVE and belongs to
 * an active, APPROVED organization of the matching type.
 *
 * @param {object} businessUser - req.businessUser populated by businessGuard
 * @param {string[]} [allowedRoles] - Optional allowed BusinessType roles
 * @returns {Promise<object>} Verified BusinessUser with organization metadata
 */
async function requireActiveBusinessPartner(businessUser, allowedRoles = null) {
  if (!businessUser?.id || !businessUser?.organization_id) {
    throw ApiError.unauthorized('Business authentication required.');
  }
  if (Array.isArray(allowedRoles) && allowedRoles.length > 0 && !allowedRoles.includes(businessUser.role)) {
    throw ApiError.forbidden(`Access restricted to ${allowedRoles.join(' or ')}.`);
  }

  const member = await prisma.businessUser.findFirst({
    where: {
      id: businessUser.id,
      organization_id: businessUser.organization_id,
      role: businessUser.role,
      status: 'ACTIVE',
      organization: {
        id: businessUser.organization_id,
        type: businessUser.role,
        is_active: true,
        approval_status: 'APPROVED',
      },
    },
    include: {
      organization: {
        select: {
          id: true,
          name: true,
          code: true,
          type: true,
          city: true,
          state: true,
          country: true,
        },
      },
    },
  });

  if (!member) {
    throw ApiError.forbidden('Active approved business partner membership required.');
  }

  return member;
}

module.exports = { requireActiveBusinessPartner };
