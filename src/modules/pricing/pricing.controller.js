'use strict';

const pricingService = require('./pricing.service');
const { validateSheetFile } = require('./pricing.validation');
const { sendSuccess, paginated } = require('../../core/utils/ApiResponse');

const pricingController = {
  async listPartnerUpdates(req, res) {
    const { updates, pagination } = await pricingService.listPartnerUpdates(req.businessUser, req.query);
    return sendSuccess(res, { updates }, 200, pagination);
  },

  async getPartnerUpdateById(req, res) {
    const data = await pricingService.getPartnerUpdateById(req.businessUser, req.params.id);
    return sendSuccess(res, data, 200);
  },

  async listPartnerSheets(req, res) {
    const { price_sheets, pagination } = await pricingService.listPartnerSheets(req.businessUser, req.query);
    return sendSuccess(res, { price_sheets }, 200, pagination);
  },

  async downloadPartnerSheet(req, res) {
    const data = await pricingService.downloadPartnerSheet(req.businessUser, req.params.id);
    return sendSuccess(res, data, 200);
  },

  async adminListUpdates(req, res) {
    const { updates, pagination } = await pricingService.adminListUpdates(req.query);
    return paginated(res, updates, pagination);
  },

  async adminCreateUpdate(req, res) {
    const data = await pricingService.adminCreateUpdate(req.body, req.admin, req.auditContext);
    return sendSuccess(res, data, 201);
  },

  async adminUpdateUpdate(req, res) {
    const data = await pricingService.adminUpdateUpdate(req.params.id, req.body, req.admin, req.auditContext);
    return sendSuccess(res, data, 200);
  },

  async adminDeleteUpdate(req, res) {
    const data = await pricingService.adminDeleteUpdate(req.params.id, req.admin, req.auditContext);
    return sendSuccess(res, data, 200);
  },

  async adminListSheets(req, res) {
    const { price_sheets, pagination } = await pricingService.adminListSheets(req.query);
    return paginated(res, price_sheets, pagination);
  },

  async adminCreateSheet(req, res) {
    const data = await pricingService.adminCreateSheet(req.body, req.admin, req.auditContext);
    return sendSuccess(res, data, 201);
  },

  async adminUploadSheetFile(req, res) {
    validateSheetFile(req.file);
    const data = await pricingService.adminUploadSheetFile(req.params.id, req.file, req.admin, req.auditContext);
    return sendSuccess(res, data, 200);
  },

  async adminUpdateSheet(req, res) {
    const data = await pricingService.adminUpdateSheet(req.params.id, req.body, req.admin, req.auditContext);
    return sendSuccess(res, data, 200);
  },

  async adminPreviewSheet(req, res) {
    const data = await pricingService.adminPreviewSheet(req.params.id);
    return sendSuccess(res, data, 200);
  },

  async adminDeleteSheet(req, res) {
    const data = await pricingService.adminDeleteSheet(req.params.id, req.admin, req.auditContext);
    return sendSuccess(res, data, 200);
  },
};

module.exports = pricingController;
