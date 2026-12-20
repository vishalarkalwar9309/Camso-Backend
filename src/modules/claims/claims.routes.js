'use strict';

const { Router } = require('express');
const businessGuard = require('../../core/middleware/businessGuard');
const asyncHandler = require('../../core/utils/asyncHandler');
const { upload } = require('../../core/utils/mediaUpload');
const controller = require('./claims.controller');
const {
  validate,
  createClaimSchema,
  listClaimsSchema,
  claimIdParamSchema,
  attachmentParamsSchema,
  createMessageSchema,
  attachmentBodySchema,
} = require('./claims.validation');

const router = Router();

router.use((req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
});
router.use(businessGuard);

router.get('/', validate(listClaimsSchema, 'query'), asyncHandler(controller.listOrgClaims));
router.post('/', validate(createClaimSchema, 'body'), asyncHandler(controller.createClaim));
router.get('/:id', validate(claimIdParamSchema, 'params'), asyncHandler(controller.getOrgClaimById));

router.post(
  '/:id/attachments',
  validate(claimIdParamSchema, 'params'),
  upload.single('file'),
  validate(attachmentBodySchema, 'body'),
  asyncHandler(controller.uploadAttachment)
);

router.get(
  '/:id/attachments/:attId/download',
  validate(attachmentParamsSchema, 'params'),
  asyncHandler(controller.downloadOrgAttachment)
);

router.get('/:id/messages', validate(claimIdParamSchema, 'params'), asyncHandler(controller.listOrgMessages));
router.post(
  '/:id/messages',
  validate(claimIdParamSchema, 'params'),
  validate(createMessageSchema, 'body'),
  asyncHandler(controller.addPartnerMessage)
);

module.exports = router;
