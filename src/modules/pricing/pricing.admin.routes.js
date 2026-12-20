'use strict';

const { Router } = require('express');
const multer = require('multer');
const trustedAdmin = require('../../core/middleware/trustedAdmin');
const asyncHandler = require('../../core/utils/asyncHandler');
const controller = require('./pricing.controller');
const {
  validate,
  listPricingSchema,
  idParamSchema,
  createPricingUpdateSchema,
  updatePricingUpdateSchema,
  createPriceSheetSchema,
  updatePriceSheetSchema,
} = require('./pricing.validation');

const sheetUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
});

const router = Router();
router.use((req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
});

router.get('/updates', trustedAdmin('SUPER_ADMIN', 'CONTENT_ADMIN', 'MARKETING', 'VIEWER'), validate(listPricingSchema, 'query'), asyncHandler(controller.adminListUpdates));
router.post('/updates', trustedAdmin('SUPER_ADMIN', 'CONTENT_ADMIN', 'MARKETING'), validate(createPricingUpdateSchema, 'body'), asyncHandler(controller.adminCreateUpdate));
router.patch('/updates/:id', trustedAdmin('SUPER_ADMIN', 'CONTENT_ADMIN', 'MARKETING'), validate(idParamSchema, 'params'), validate(updatePricingUpdateSchema, 'body'), asyncHandler(controller.adminUpdateUpdate));
router.delete('/updates/:id', trustedAdmin('SUPER_ADMIN', 'CONTENT_ADMIN'), validate(idParamSchema, 'params'), asyncHandler(controller.adminDeleteUpdate));

router.get('/sheets', trustedAdmin('SUPER_ADMIN', 'CONTENT_ADMIN', 'MARKETING', 'VIEWER'), validate(listPricingSchema, 'query'), asyncHandler(controller.adminListSheets));
router.post('/sheets', trustedAdmin('SUPER_ADMIN', 'CONTENT_ADMIN', 'MARKETING'), validate(createPriceSheetSchema, 'body'), asyncHandler(controller.adminCreateSheet));
router.post('/sheets/:id/upload', trustedAdmin('SUPER_ADMIN', 'CONTENT_ADMIN', 'MARKETING'), validate(idParamSchema, 'params'), sheetUpload.single('file'), asyncHandler(controller.adminUploadSheetFile));
router.get('/sheets/:id/preview', trustedAdmin('SUPER_ADMIN', 'CONTENT_ADMIN', 'MARKETING', 'VIEWER'), validate(idParamSchema, 'params'), asyncHandler(controller.adminPreviewSheet));
router.patch('/sheets/:id', trustedAdmin('SUPER_ADMIN', 'CONTENT_ADMIN', 'MARKETING'), validate(idParamSchema, 'params'), validate(updatePriceSheetSchema, 'body'), asyncHandler(controller.adminUpdateSheet));
router.delete('/sheets/:id', trustedAdmin('SUPER_ADMIN', 'CONTENT_ADMIN'), validate(idParamSchema, 'params'), asyncHandler(controller.adminDeleteSheet));

module.exports = router;
