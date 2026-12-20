'use strict';

const { Router } = require('express');
const businessGuard = require('../../core/middleware/businessGuard');
const requireBusinessRole = require('../../core/middleware/requireBusinessRole');
const asyncHandler = require('../../core/utils/asyncHandler');
const controller = require('./pricing.controller');
const { validate, listPricingSchema, idParamSchema } = require('./pricing.validation');

// Mounted at /api/v1/distributor (matches StockPricingRepository)
const distributorRouter = Router();
distributorRouter.use((req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
});
distributorRouter.use(businessGuard, requireBusinessRole('DISTRIBUTOR'));

distributorRouter.get('/pricing-updates', validate(listPricingSchema, 'query'), asyncHandler(controller.listPartnerUpdates));
distributorRouter.get('/pricing-updates/:id', validate(idParamSchema, 'params'), asyncHandler(controller.getPartnerUpdateById));
distributorRouter.get('/price-sheets', validate(listPricingSchema, 'query'), asyncHandler(controller.listPartnerSheets));
distributorRouter.get('/price-sheets/:id/download', validate(idParamSchema, 'params'), asyncHandler(controller.downloadPartnerSheet));

// Alias mounted at /api/v1/pricing
const pricingRouter = Router();
pricingRouter.use((req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
});
pricingRouter.use(businessGuard, requireBusinessRole('DISTRIBUTOR', 'DEALER'));
pricingRouter.get('/updates', validate(listPricingSchema, 'query'), asyncHandler(controller.listPartnerUpdates));
pricingRouter.get('/updates/:id', validate(idParamSchema, 'params'), asyncHandler(controller.getPartnerUpdateById));

module.exports = { distributorRouter, pricingRouter };
