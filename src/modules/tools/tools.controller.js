'use strict';

const toolsService = require('./tools.service');
const { sendSuccess } = require('../../core/utils/ApiResponse');

const toolsController = {
  async productSelector(req, res) {
    const criteria = req.method === 'POST' ? req.body : req.query;
    const items = await toolsService.runProductSelector(criteria);
    return sendSuccess(res, { items }, 200);
  },

  async reverseTrackSelector(req, res) {
    const criteria = req.method === 'POST' ? req.body : req.query;
    const items = await toolsService.runReverseTrackSelector(criteria);
    return sendSuccess(res, { items }, 200);
  },

  async rubberPadSelector(req, res) {
    const criteria = req.method === 'POST' ? req.body : req.query;
    const items = await toolsService.runRubberPadSelector(criteria);
    return sendSuccess(res, { items }, 200);
  },

  async getCalculatorConfig(req, res) {
    const data = await toolsService.getCalculatorConfig(req.params.toolCode);
    return sendSuccess(res, data, 200);
  },

  async calculate(req, res) {
    const code = req.params.toolCode || req.routeToolCode;
    const data = await toolsService.executeCalculator(code, req.body);
    return sendSuccess(res, data, 200);
  },

  async listHistory(req, res) {
    const { entries, pagination } = await toolsService.listCalculationHistory(req.principal, req.query);
    return sendSuccess(res, { entries }, 200, pagination);
  },

  async saveHistory(req, res) {
    const entry = await toolsService.saveCalculationHistory(req.principal, req.body);
    return sendSuccess(res, entry, 201);
  },

  async deleteHistory(req, res) {
    const calculationsService = require('../calculations/calculations.service');
    const result = await calculationsService.deleteCalculation(req.principal, req.params.id, req.query);
    return sendSuccess(res, result, 200);
  },

  async adminListFitmentRules(req, res) {
    const rules = await toolsService.adminListFitmentRules(req.query);
    return sendSuccess(res, rules, 200);
  },

  async adminCreateFitmentRule(req, res) {
    const created = await toolsService.adminCreateFitmentRule(req.body, req.admin, req.auditContext);
    return sendSuccess(res, created, 201);
  },

  async adminUpdateFitmentRule(req, res) {
    const updated = await toolsService.adminUpdateFitmentRule(
      req.params.id,
      req.body,
      req.admin,
      req.auditContext
    );
    return sendSuccess(res, updated, 200);
  },

  async adminDeleteFitmentRule(req, res) {
    const updated = await toolsService.adminDeleteFitmentRule(
      req.params.id,
      req.admin,
      req.auditContext
    );
    return sendSuccess(res, updated, 200);
  },

  async adminListCalculatorConfigs(req, res) {
    const configs = await toolsService.adminListCalculatorConfigs();
    return sendSuccess(res, configs, 200);
  },

  async adminUpsertCalculatorConfig(req, res) {
    const updated = await toolsService.adminUpsertCalculatorConfig(
      req.params.toolType,
      req.body,
      req.admin,
      req.auditContext
    );
    return sendSuccess(res, updated, 200);
  },
};

module.exports = toolsController;
