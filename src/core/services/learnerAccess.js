'use strict';

const db = require('../../config/database');
const { hasEntitlement } = require('../../modules/employee/employee.service');

// Client claims select the kind of account to check, never the audience on their own.
async function currentRole(req) {
  const user = req.user;
  if (!user?.id || user.is_guest || req.headers.authorization?.startsWith('Bearer demo_mode_')) return null;
  if (user.is_business && user.org_id) {
    const partner = await db.businessUser.findFirst({
      where: {
        id: user.id, role: user.role, status: 'ACTIVE', organization_id: user.org_id,
        organization: { type: user.role, is_active: true, approval_status: 'APPROVED' },
      },
      select: { role: true },
    });
    return partner?.role;
  }
  if (user.role === 'END_USER' && await hasEntitlement(user.id)) return 'EMPLOYEE';
  return null;
}

module.exports = currentRole;
