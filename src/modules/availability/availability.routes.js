'use strict';

const { Router } = require('express');
const authGuard = require('../../core/middleware/authGuard');
const businessGuard = require('../../core/middleware/businessGuard');
const requireBusinessRole = require('../../core/middleware/requireBusinessRole');
const currentRole = require('../../core/services/learnerAccess');
const { activeAdmin } = require('../../core/middleware/trustedAdmin');
const asyncHandler = require('../../core/utils/asyncHandler');
const ApiError = require('../../core/utils/ApiError');
const controller = require('./availability.controller');
const {
  validate,
  listAvailabilitySchema,
  productIdParamSchema,
  createDealerReportSchema,
} = require('./availability.validation');

async function requireRestrictedAccess(req, res, next) {
  if (req.admin?.id) {
    const admin = await activeAdmin(req.admin);
    if (admin) return next();
  }
  const role = await currentRole(req);
  if (!role) {
    return next(ApiError.forbidden('Approved partner or employee access required to view product availability.'));
  }
  return next();
}

const availabilityRouter = Router();
availabilityRouter.use((req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
});
availabilityRouter.use(authGuard, requireRestrictedAccess);
availabilityRouter.get('/', validate(listAvailabilitySchema, 'query'), asyncHandler(controller.listRestricted));
availabilityRouter.get('/product/:productId', validate(productIdParamSchema, 'params'), asyncHandler(controller.getByProduct));

// Reverse flow alias for business dealers/distributors
const dealerReportAliasRouter = Router();
dealerReportAliasRouter.use(businessGuard, requireBusinessRole('DEALER', 'DISTRIBUTOR'));
dealerReportAliasRouter.post('/dealer-report', validate(createDealerReportSchema, 'body'), asyncHandler(controller.submitStockReport));
availabilityRouter.use(dealerReportAliasRouter);

// Mounted at /api/v1/dealer/stock-reports to match Flutter StockPricingRepository
const dealerStockReportsRouter = Router();
dealerStockReportsRouter.use((req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
});
dealerStockReportsRouter.use(businessGuard, requireBusinessRole('DEALER', 'DISTRIBUTOR'));
dealerStockReportsRouter.get('/config', asyncHandler(controller.getStockReportConfig));
dealerStockReportsRouter.get('/', asyncHandler(controller.listOrgStockReports));
dealerStockReportsRouter.post('/', validate(createDealerReportSchema, 'body'), asyncHandler(controller.submitStockReport));

module.exports = {
  availabilityRouter,
  dealerStockReportsRouter,
  requireRestrictedAccess,
};
