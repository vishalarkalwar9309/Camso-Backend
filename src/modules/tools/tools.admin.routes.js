'use strict';

const { Router } = require('express');
const trustedAdmin = require('../../core/middleware/trustedAdmin');
const asyncHandler = require('../../core/utils/asyncHandler');
const controller = require('./tools.controller');
const {
  validate,
  fitmentRuleCreateSchema,
  fitmentRuleUpdateSchema,
  calculatorConfigUpsertSchema,
} = require('./tools.validation');

const router = Router();
router.use((req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
});

router.get('/fitment-rules', trustedAdmin('SUPER_ADMIN', 'CONTENT_ADMIN', 'MARKETING', 'VIEWER'), asyncHandler(controller.adminListFitmentRules));
router.post('/fitment-rules', trustedAdmin('SUPER_ADMIN', 'CONTENT_ADMIN'), validate(fitmentRuleCreateSchema, 'body'), asyncHandler(controller.adminCreateFitmentRule));
router.patch('/fitment-rules/:id', trustedAdmin('SUPER_ADMIN', 'CONTENT_ADMIN'), validate(fitmentRuleUpdateSchema, 'body'), asyncHandler(controller.adminUpdateFitmentRule));
router.delete('/fitment-rules/:id', trustedAdmin('SUPER_ADMIN', 'CONTENT_ADMIN'), asyncHandler(controller.adminDeleteFitmentRule));

router.get('/calculators', trustedAdmin('SUPER_ADMIN', 'CONTENT_ADMIN', 'MARKETING', 'VIEWER'), asyncHandler(controller.adminListCalculatorConfigs));
router.put('/calculators/:toolType', trustedAdmin('SUPER_ADMIN', 'CONTENT_ADMIN'), validate(calculatorConfigUpsertSchema, 'body'), asyncHandler(controller.adminUpsertCalculatorConfig));

module.exports = router;
