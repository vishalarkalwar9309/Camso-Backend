'use strict';

const claimsService = require('./claims.service');
const { validateAttachmentFile } = require('./claims.validation');
const { sendSuccess, paginated } = require('../../core/utils/ApiResponse');

const claimsController = {
  async listOrgClaims(req, res) {
    const { claims, config, pagination } = await claimsService.listOrgClaims(req.businessUser, req.query);
    return sendSuccess(res, { claims, config }, 200, pagination);
  },

  async getOrgClaimById(req, res) {
    const claim = await claimsService.getOrgClaimById(req.businessUser, req.params.id);
    return sendSuccess(res, { claim }, 200);
  },

  async createClaim(req, res) {
    const claim = await claimsService.createClaim(req.businessUser, req.body);
    return sendSuccess(res, { claim }, 201);
  },

  async uploadAttachment(req, res) {
    const kind = req.body.kind || 'PHOTO';
    validateAttachmentFile(req.file, kind);
    const attachment = await claimsService.uploadAttachment(
      req.businessUser,
      req.params.id,
      req.file,
      { kind, file_name: req.body.file_name }
    );
    return sendSuccess(res, attachment, 201);
  },

  async downloadOrgAttachment(req, res) {
    const data = await claimsService.downloadOrgAttachment(
      req.businessUser,
      req.params.id,
      req.params.attId
    );
    return sendSuccess(res, data, 200);
  },

  async listOrgMessages(req, res) {
    const messages = await claimsService.listOrgMessages(req.businessUser, req.params.id);
    return sendSuccess(res, { messages }, 200);
  },

  async addPartnerMessage(req, res) {
    const message = await claimsService.addPartnerMessage(req.businessUser, req.params.id, req.body);
    return sendSuccess(res, { message }, 201);
  },

  async adminListClaims(req, res) {
    const { claims, pagination } = await claimsService.adminListClaims(req.query);
    return paginated(res, claims, pagination);
  },

  async adminGetClaimById(req, res) {
    const claim = await claimsService.adminGetClaimById(req.params.id);
    return sendSuccess(res, claim, 200);
  },

  async adminUpdateStatus(req, res) {
    const claim = await claimsService.adminUpdateClaimStatus(
      req.params.id,
      req.body,
      req.admin,
      req.auditContext
    );
    return sendSuccess(res, claim, 200);
  },

  async adminAddMessage(req, res) {
    const message = await claimsService.adminAddMessage(
      req.params.id,
      req.body,
      req.admin,
      req.auditContext
    );
    return sendSuccess(res, message, 201);
  },

  async adminDownloadAttachment(req, res) {
    const data = await claimsService.adminDownloadAttachment(req.params.id, req.params.attId);
    return sendSuccess(res, data, 200);
  },
};

module.exports = claimsController;
