'use strict';

const { Router } = require('express');
const trustedAdmin = require('../../core/middleware/trustedAdmin');
const asyncHandler = require('../../core/utils/asyncHandler');
const controller = require('./availability.controller');
const {
  validate,
  listAvailabilitySchema,
  idParamSchema,
  adminCreateAvailabilitySchema,
  adminUpdateAvailabilitySchema,
  listReportsSchema,
  reviewReportSchema,
} = require('./availability.validation');

const router = Router();
router.use((req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
});

router.get('/reports', trustedAdmin('SUPER_ADMIN', 'CONTENT_ADMIN', 'MARKETING', 'VIEWER'), validate(listReportsSchema, 'query'), asyncHandler(controller.adminListReports));
router.patch('/reports/:id', trustedAdmin('SUPER_ADMIN', 'CONTENT_ADMIN'), validate(idParamSchema, 'params'), validate(reviewReportSchema, 'body'), asyncHandler(controller.adminReviewReport));

router.get('/', trustedAdmin('SUPER_ADMIN', 'CONTENT_ADMIN', 'MARKETING', 'VIEWER'), validate(listAvailabilitySchema, 'query'), asyncHandler(controller.adminListAvailability));
router.post('/', trustedAdmin('SUPER_ADMIN', 'CONTENT_ADMIN'), validate(adminCreateAvailabilitySchema, 'body'), asyncHandler(controller.adminCreateAvailability));
router.patch('/:id', trustedAdmin('SUPER_ADMIN', 'CONTENT_ADMIN'), validate(idParamSchema, 'params'), validate(adminUpdateAvailabilitySchema, 'body'), asyncHandler(controller.adminUpdateAvailability));
router.delete('/:id', trustedAdmin('SUPER_ADMIN', 'CONTENT_ADMIN'), validate(idParamSchema, 'params'), asyncHandler(controller.adminDeactivateAvailability));

module.exports = router;
