'use strict';

const Joi = require('joi');
const { StockStatus } = require('@prisma/client');
const ApiError = require('../../core/utils/ApiError');

const listAvailabilitySchema = Joi.object({
  product_id: Joi.string().trim().max(100).optional(),
  region: Joi.string().trim().max(100).optional(),
  stock_status: Joi.string().trim().uppercase().valid(...Object.values(StockStatus)).optional(),
  page: Joi.number().integer().min(1).default(1),
  pageSize: Joi.number().integer().min(1).max(100).default(20),
});

const productIdParamSchema = Joi.object({
  productId: Joi.string().trim().min(2).max(120).required(),
});

const idParamSchema = Joi.object({
  id: Joi.string().trim().min(4).max(100).required(),
});

const createDealerReportSchema = Joi.object({
  product_id: Joi.string().trim().max(100).optional().allow('', null),
  product_name: Joi.string().trim().min(1).max(255).required(),
  product_code: Joi.string().trim().max(100).optional().allow('', null),
  stock_status: Joi.string()
    .trim()
    .uppercase()
    .replace(/[\s-]+/g, '_')
    .valid(...Object.values(StockStatus))
    .required(),
  stock_quantity: Joi.number().integer().min(0).max(1000000).required(),
  lead_time: Joi.string().trim().max(100).optional().allow('', null),
  location: Joi.string().trim().max(200).optional().allow('', null),
  notes: Joi.string().trim().max(2000).optional().allow('', null),
});

const adminCreateAvailabilitySchema = Joi.object({
  product_id: Joi.string().trim().min(4).max(100).required(),
  organization_id: Joi.string().trim().min(4).max(100).optional().allow('', null),
  region: Joi.string().trim().min(1).max(100).default('GLOBAL'),
  stock_status: Joi.string().trim().uppercase().valid(...Object.values(StockStatus)).required(),
  available_qty: Joi.number().integer().min(0).max(1000000).default(0),
  lead_time_days: Joi.number().integer().min(0).max(365).default(0),
  lead_time_label: Joi.string().trim().max(100).optional().allow('', null),
  notes: Joi.string().trim().max(2000).optional().allow('', null),
  is_active: Joi.boolean().default(true),
});

const adminUpdateAvailabilitySchema = Joi.object({
  organization_id: Joi.string().trim().min(4).max(100).optional().allow('', null),
  region: Joi.string().trim().min(1).max(100).optional(),
  stock_status: Joi.string().trim().uppercase().valid(...Object.values(StockStatus)).optional(),
  available_qty: Joi.number().integer().min(0).max(1000000).optional(),
  lead_time_days: Joi.number().integer().min(0).max(365).optional(),
  lead_time_label: Joi.string().trim().max(100).optional().allow('', null),
  notes: Joi.string().trim().max(2000).optional().allow('', null),
  is_active: Joi.boolean().optional(),
}).min(1);

const listReportsSchema = Joi.object({
  review_status: Joi.string().trim().uppercase().valid('RECEIVED', 'VERIFIED', 'APPLIED').optional(),
  page: Joi.number().integer().min(1).default(1),
  pageSize: Joi.number().integer().min(1).max(100).default(20),
});

const reviewReportSchema = Joi.object({
  review_status: Joi.string().trim().uppercase().valid('RECEIVED', 'VERIFIED', 'APPLIED').required(),
  apply_to_inventory: Joi.boolean().default(false),
});

function validate(schema, source = 'body') {
  return (req, res, next) => {
    const data = { ...(req[source] || {}) };
    const { error, value } = schema.validate(data, { abortEarly: false, stripUnknown: true });
    if (error) {
      return next(
        ApiError.badRequest(
          'Validation failed.',
          error.details.map((d) => ({ field: d.path.join('.'), message: d.message }))
        )
      );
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

module.exports = {
  listAvailabilitySchema,
  productIdParamSchema,
  idParamSchema,
  createDealerReportSchema,
  adminCreateAvailabilitySchema,
  adminUpdateAvailabilitySchema,
  listReportsSchema,
  reviewReportSchema,
  validate,
};
