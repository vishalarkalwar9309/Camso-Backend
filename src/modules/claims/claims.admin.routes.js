'use strict';

const { Router } = require('express');
const trustedAdmin = require('../../core/middleware/trustedAdmin');
const asyncHandler = require('../../core/utils/asyncHandler');
const controller = require('./claims.controller');
const {
  validate,
  listClaimsSchema,
  claimIdParamSchema,
  attachmentParamsSchema,
  createMessageSchema,
  updateClaimStatusSchema,
} = require('./claims.validation');

const router = Router();

router.use((req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
});

router.get(
  '/',
  trustedAdmin('SUPER_ADMIN', 'CONTENT_ADMIN', 'MARKETING', 'VIEWER'),
  validate(listClaimsSchema, 'query'),
  asyncHandler(controller.adminListClaims)
);

router.get(
  '/:id',
  trustedAdmin('SUPER_ADMIN', 'CONTENT_ADMIN', 'MARKETING', 'VIEWER'),
  validate(claimIdParamSchema, 'params'),
  asyncHandler(controller.adminGetClaimById)
);

router.patch(
  '/:id/status',
  trustedAdmin('SUPER_ADMIN', 'CONTENT_ADMIN'),
  validate(claimIdParamSchema, 'params'),
  validate(updateClaimStatusSchema, 'body'),
  asyncHandler(controller.adminUpdateStatus)
);

router.post(
  '/:id/messages',
  trustedAdmin('SUPER_ADMIN', 'CONTENT_ADMIN'),
  validate(claimIdParamSchema, 'params'),
  validate(createMessageSchema, 'body'),
  asyncHandler(controller.adminAddMessage)
);

router.get(
  '/:id/attachments/:attId/download',
  trustedAdmin('SUPER_ADMIN', 'CONTENT_ADMIN', 'MARKETING', 'VIEWER'),
  validate(attachmentParamsSchema, 'params'),
  asyncHandler(controller.adminDownloadAttachment)
);

module.exports = router;
