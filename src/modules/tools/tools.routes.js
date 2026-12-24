'use strict';

const { Router } = require('express');
const authGuard = require('../../core/middleware/authGuard');
const asyncHandler = require('../../core/utils/asyncHandler');
const controller = require('./tools.controller');
const {
  validate,
  selectorQuerySchema,
  saveHistorySchema,
} = require('./tools.validation');

// Mounted at /api/v1/selectors (matches Flutter ProductDiscoveryService)
const selectorsRouter = Router();
selectorsRouter.get('/products', validate(selectorQuerySchema, 'query'), asyncHandler(controller.productSelector));
selectorsRouter.get('/reverse-track', validate(selectorQuerySchema, 'query'), asyncHandler(controller.reverseTrackSelector));
selectorsRouter.get('/rubber-pads', validate(selectorQuerySchema, 'query'), asyncHandler(controller.rubberPadSelector));

// Mounted at /api/v1/calculators (matches Flutter TechnicalCalculatorRepository)
const calculatorsRouter = Router();
calculatorsRouter.get('/history', authGuard, asyncHandler(controller.listHistory));
calculatorsRouter.post('/history', authGuard, validate(saveHistorySchema, 'body'), asyncHandler(controller.saveHistory));
calculatorsRouter.delete('/history/:id', authGuard, asyncHandler(controller.deleteHistory));
calculatorsRouter.get('/:toolCode/config', asyncHandler(controller.getCalculatorConfig));
calculatorsRouter.post('/:toolCode/calculate', asyncHandler(controller.calculate));

// Mounted at /api/v1/tools (canonical aliases)
const toolsRouter = Router();
toolsRouter.get('/product-selector/options', asyncHandler(async (req, res) => {
  const { DEFAULT_COEFFICIENTS } = require('./tools.formulas');
  return require('../../core/utils/ApiResponse').sendSuccess(res, DEFAULT_COEFFICIENTS, 200);
}));
toolsRouter.post('/product-selector', validate(selectorQuerySchema, 'body'), asyncHandler(controller.productSelector));
toolsRouter.post('/reverse-track-selector', validate(selectorQuerySchema, 'body'), asyncHandler(controller.reverseTrackSelector));
toolsRouter.post('/rubber-pad-selector', validate(selectorQuerySchema, 'body'), asyncHandler(controller.rubberPadSelector));
toolsRouter.post('/pressure-advisor', (req, _res, next) => { req.routeToolCode = 'PRESSURE_ADVISOR'; next(); }, asyncHandler(controller.calculate));
toolsRouter.post('/tkph', (req, _res, next) => { req.routeToolCode = 'TKPH_SELECTOR'; next(); }, asyncHandler(controller.calculate));
toolsRouter.post('/locs', (req, _res, next) => { req.routeToolCode = 'LOCS_CALCULATOR'; next(); }, asyncHandler(controller.calculate));
toolsRouter.post('/mhe-intensity', (req, _res, next) => { req.routeToolCode = 'MHE_INTENSITY_CALCULATOR'; next(); }, asyncHandler(controller.calculate));

module.exports = {
  selectorsRouter,
  calculatorsRouter,
  toolsRouter,
};
