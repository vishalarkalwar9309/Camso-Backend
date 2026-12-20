'use strict';

const Joi = require('joi');
const { BusinessType } = require('@prisma/client');
const ApiError = require('../../core/utils/ApiError');

const listPricingSchema = Joi.object({
  region: Joi.string().trim().max(100).optional().allow(''),
  q: Joi.string().trim().max(100).optional().allow(''),
  page: Joi.number().integer().min(1).default(1),
  pageSize: Joi.number().integer().min(1).max(100).default(20),
});

const idParamSchema = Joi.object({
  id: Joi.string().trim().min(4).max(100).required(),
});

const createPricingUpdateSchema = Joi.object({
  product_id: Joi.string().trim().max(100).optional().allow('', null),
  product_name: Joi.string().trim().min(1).max(255).required(),
  product_code: Joi.string().trim().max(100).optional().allow('', null),
  title: Joi.string().trim().min(1).max(255).required(),
  region: Joi.string().trim().min(1).max(100).default('GLOBAL'),
  country_code: Joi.string().trim().max(10).optional().allow('', null),
  currency: Joi.string().trim().min(3).max(10).uppercase().default('EUR'),
  unit_price: Joi.number().min(0).precision(2).optional().allow(null),
  previous_price: Joi.number().min(0).precision(2).optional().allow(null),
  formatted_price: Joi.string().trim().max(100).optional().allow('', null),
  effective_date: Joi.date().iso().required(),
  expiry_date: Joi.date().iso().optional().allow(null),
  change_summary: Joi.string().trim().max(2000).optional().allow('', null),
  notes: Joi.string().trim().max(2000).optional().allow('', null),
  items: Joi.array().items(Joi.object()).optional().allow(null),
  is_confirmed: Joi.boolean().default(true),
  status: Joi.string().trim().max(40).default('ACTIVE'),
  is_published: Joi.boolean().default(false),
  notify: Joi.boolean().default(false),
});

const updatePricingUpdateSchema = createPricingUpdateSchema
  .fork(['product_name', 'title', 'effective_date'], (s) => s.optional())
  .min(1);

const createPriceSheetSchema = Joi.object({
  title: Joi.string().trim().min(1).max(255).required(),
  description: Joi.string().trim().max(2000).optional().allow('', null),
  region: Joi.string().trim().min(1).max(100).default('GLOBAL'),
  currency: Joi.string().trim().min(3).max(10).uppercase().default('EUR'),
  effective_date: Joi.date().iso().required(),
  format: Joi.string().trim().uppercase().valid('PDF', 'XLSX', 'CSV').default('PDF'),
  allowed_roles: Joi.array().items(Joi.string().valid(...Object.values(BusinessType))).min(1).default(['DISTRIBUTOR']),
  is_published: Joi.boolean().default(false),
});

const updatePriceSheetSchema = createPriceSheetSchema
  .fork(['title', 'effective_date'], (s) => s.optional())
  .min(1);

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

function validateSheetFile(file) {
  const b = file?.buffer;
  if (!b || !b.length) throw ApiError.badRequest('Price sheet file is required.');
  if (file.size > 25 * 1024 * 1024) throw ApiError.badRequest('Price sheet exceeds 25 MB limit.');
  const isPdf = b.length >= 5 && b.subarray(0, 5).toString() === '%PDF-';
  const isZip = b.length >= 2 && b.subarray(0, 2).toString('hex') === '504b'; // xlsx
  const isCsv = file.mimetype === 'text/csv' || (file.originalname || '').toLowerCase().endsWith('.csv');
  if (!isPdf && !isZip && !isCsv) {
    throw ApiError.badRequest('Price sheet must be a valid PDF, XLSX, or CSV file.');
  }
}

module.exports = {
  listPricingSchema,
  idParamSchema,
  createPricingUpdateSchema,
  updatePricingUpdateSchema,
  createPriceSheetSchema,
  updatePriceSheetSchema,
  validate,
  validateSheetFile,
};
