'use strict';

const Joi = require('joi');
const { ClaimStatus, ClaimAttachmentKind } = require('@prisma/client');
const ApiError = require('../../core/utils/ApiError');

const createClaimSchema = Joi.object({
  product_id: Joi.string().trim().min(4).max(100).optional().allow('', null),
  product_name: Joi.string().trim().min(1).max(255).required(),
  product_code: Joi.string().trim().max(100).optional().allow('', null),
  serial_number: Joi.string().trim().max(120).optional().allow('', null),
  invoice_number: Joi.string().trim().max(120).optional().allow('', null),
  description: Joi.string().trim().min(5).max(5000).required(),
});

const listClaimsSchema = Joi.object({
  status: Joi.string().trim().uppercase().valid(...Object.values(ClaimStatus)).optional(),
  organization_id: Joi.string().trim().max(100).optional(),
  q: Joi.string().trim().max(100).optional().allow(''),
  page: Joi.number().integer().min(1).default(1),
  pageSize: Joi.number().integer().min(1).max(100).default(20),
});

const claimIdParamSchema = Joi.object({
  id: Joi.string().trim().min(4).max(100).required(),
});

const attachmentParamsSchema = Joi.object({
  id: Joi.string().trim().min(4).max(100).required(),
  attId: Joi.string().trim().min(4).max(100).required(),
});

const createMessageSchema = Joi.object({
  body: Joi.string().trim().min(1).max(4000),
  message: Joi.string().trim().min(1).max(4000),
}).or('body', 'message');

const updateClaimStatusSchema = Joi.object({
  status: Joi.string().trim().uppercase().valid(...Object.values(ClaimStatus)).required(),
  status_explanation: Joi.string().trim().max(2000).optional().allow('', null),
  resolution_notes: Joi.string().trim().max(4000).optional().allow('', null),
});

const attachmentBodySchema = Joi.object({
  kind: Joi.string().trim().uppercase().valid(...Object.values(ClaimAttachmentKind)).default('PHOTO'),
  file_name: Joi.string().trim().max(255).optional().allow('', null),
});

function validate(schema, source = 'body') {
  return (req, res, next) => {
    const data = { ...(req[source] || {}) };
    const { error, value } = schema.validate(data, { abortEarly: false, stripUnknown: true });
    if (error) {
      const details = error.details.map((d) => ({
        field: d.path.join('.'),
        message: d.message,
      }));
      return next(ApiError.badRequest('Validation failed.', details));
    }
    if (source === 'query' && req.query && typeof req.query === 'object') {
      for (const k of Object.keys(req.query)) delete req.query[k];
      Object.assign(req.query, value);
    } else {
      req[source] = value;
    }
    next();
  };
}

function validateAttachmentFile(file, kind) {
  const b = file?.buffer;
  if (!b || !b.length) {
    throw ApiError.badRequest('Attachment file is required.');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw ApiError.badRequest('Attachment exceeds 10 MB maximum file size.');
  }

  const isPng = b.length >= 8 && b.subarray(0, 8).toString('hex') === '89504e470d0a1a0a';
  const isJpg = b.length >= 3 && b.subarray(0, 3).toString('hex') === 'ffd8ff';
  const isWebp = b.length >= 12 && b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP';
  const isPdf = b.length >= 5 && b.subarray(0, 5).toString() === '%PDF-';

  if (kind === 'PHOTO') {
    if (!isPng && !isJpg && !isWebp) {
      throw ApiError.badRequest('Claim photos must be PNG, JPEG, or WebP images.');
    }
    return;
  }

  if (!isPdf && !isPng && !isJpg && !isWebp) {
    throw ApiError.badRequest('Claim invoices must be PDF, PNG, JPEG, or WebP files.');
  }
}

module.exports = {
  createClaimSchema,
  listClaimsSchema,
  claimIdParamSchema,
  attachmentParamsSchema,
  createMessageSchema,
  updateClaimStatusSchema,
  attachmentBodySchema,
  validate,
  validateAttachmentFile,
};
