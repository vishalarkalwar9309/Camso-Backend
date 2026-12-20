'use strict';

const availabilityService = require('./availability.service');
const { sendSuccess, paginated } = require('../../core/utils/ApiResponse');

const availabilityController = {
  async listRestricted(req, res) {
    const { items, pagination } = await availabilityService.listRestrictedAvailability(req.query);
    return paginated(res, items, pagination);
  },

  async getByProduct(req, res) {
    const identifier = req.params.productId || req.params.idOrSlug;
    const data = await availabilityService.getProductAvailability(identifier, req.query.region);
    return sendSuccess(res, data, 200);
  },

  async getStockReportConfig(req, res) {
    return sendSuccess(res, availabilityService.getStockReportConfig(), 200);
  },

  async submitStockReport(req, res) {
    const data = await availabilityService.submitDealerStockReport(req.businessUser, req.body);
    return sendSuccess(res, data, 201);
  },

  async listOrgStockReports(req, res) {
    const { reports, pagination } = await availabilityService.listOrgStockReports(req.businessUser, req.query);
    return paginated(res, reports, pagination);
  },

  async adminListAvailability(req, res) {
    const { items, pagination } = await availabilityService.adminListAvailability(req.query);
    return paginated(res, items, pagination);
  },

  async adminCreateAvailability(req, res) {
    const created = await availabilityService.adminCreateAvailability(req.body, req.admin, req.auditContext);
    return sendSuccess(res, created, 201);
  },

  async adminUpdateAvailability(req, res) {
    const updated = await availabilityService.adminUpdateAvailability(
      req.params.id,
      req.body,
      req.admin,
      req.auditContext
    );
    return sendSuccess(res, updated, 200);
  },

  async adminDeactivateAvailability(req, res) {
    const updated = await availabilityService.adminDeactivateAvailability(
      req.params.id,
      req.admin,
      req.auditContext
    );
    return sendSuccess(res, updated, 200);
  },

  async adminListReports(req, res) {
    const { reports, pagination } = await availabilityService.adminListReports(req.query);
    return paginated(res, reports, pagination);
  },

  async adminReviewReport(req, res) {
    const updated = await availabilityService.adminReviewReport(
      req.params.id,
      req.body,
      req.admin,
      req.auditContext
    );
    return sendSuccess(res, updated, 200);
  },
};

module.exports = availabilityController;
