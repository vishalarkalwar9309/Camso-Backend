'use strict';

/**
 * search.validation — Joi schemas for search, recent searches, and popular searches.
 */

const Joi = require('joi');
const ApiError = require('../../core/utils/ApiError');

function validate(schema, source = 'query', allowUnknown = false) {
  return (req, res, next) => {
    const data = req[source]; // Express 5 exposes req.query via a getter.
    const { error, value } = schema.validate(data, {
      abortEarly: false,
      stripUnknown: !allowUnknown,
      allowUnknown,
    });

    if (error) {
      const details = error.details.map((d) => ({
        field: d.path.join('.'),
        message: d.message,
      }));
      return next(ApiError.badRequest('Validation failed.', details));
    }

    if (source === 'query') {
      req.validatedQuery = value;
    } else {
      req[source] = value;
    }
    next();
  };
}

const location = Joi.string().trim().uppercase().pattern(/^(?:[A-Z]{2}|GLOBAL)$/);
const guidedValue = Joi.string().trim().max(200);
const searchQuerySchema = Joi.object({
  country: location,
  region: location,
  vehicle_model: guidedValue,
  equipment_model: guidedValue,
  application_type: guidedValue,
  industry_segment: guidedValue,
  q:        Joi.string().trim().max(100).optional().allow(''),
  category: Joi.string().trim().max(100).optional(),
  page:     Joi.number().integer().min(1).default(1),
  pageSize: Joi.number().integer().min(1).max(100).default(20),
}).pattern(/^spec_.+$/, guidedValue.allow('')).oxor('country', 'region');

const recentQuerySchema = Joi.object({
  limit: Joi.number().integer().min(1).max(50).default(10),
});

const popularQuerySchema = Joi.object({
  country: location,
  region: location,
  limit: Joi.number().integer().min(1).max(20).default(10),
}).oxor('country', 'region');

module.exports = {
  validate,
  searchQuerySchema,
  recentQuerySchema,
  popularQuerySchema,
};
