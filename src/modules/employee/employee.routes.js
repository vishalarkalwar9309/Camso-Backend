'use strict';

const router = require('express').Router();
const Joi = require('joi');
const authGuard = require('../../core/middleware/authGuard');
const adminGuard = require('../../core/middleware/adminGuard');
const trustedAdmin = require('../../core/middleware/trustedAdmin');
const { sendSuccess } = require('../../core/utils/ApiResponse');
const ApiError = require('../../core/utils/ApiError');
const employee = require('./employee.service');

router.get('/business/employee/portal', authGuard, async (req, res) => {
  await employee.requireEmployee(req.user, req);
  const { value, error } = Joi.string().lowercase().pattern(/^[a-z]{2}$/).default('en').validate(req.query.lang);
  if (error) throw ApiError.badRequest('Invalid language.');
  res.set('Cache-Control', 'private, no-store');
  return sendSuccess(res, await employee.portal(value));
});

router.put('/admin/employee-entitlements/:userId', adminGuard, trustedAdmin('SUPER_ADMIN'), async (req, res) => {
  const { error } = Joi.object({ enabled: Joi.boolean().strict().required() }).required().validate(req.body);
  if (error || !/^[a-zA-Z0-9_-]{1,100}$/.test(req.params.userId)) {
    throw ApiError.badRequest('Expected a user ID and a boolean enabled flag.');
  }
  return sendSuccess(res, await employee.setEntitlement(req.params.userId, req.body.enabled, req.admin));
});

module.exports = router;
