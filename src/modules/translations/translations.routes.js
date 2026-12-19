'use strict';

const router = require('express').Router();
const Joi = require('joi');
const trustedAdmin = require('../../core/middleware/trustedAdmin');
const { sendSuccess } = require('../../core/utils/ApiResponse');
const ApiError = require('../../core/utils/ApiError');
const service = require('./translations.service');

const language = Joi.string().trim().lowercase().pattern(/^[a-z]{2}$/).required();
const query = Joi.object({
  language_code: language,
  q: Joi.string().trim().max(100).allow(''),
  page: Joi.number().integer().min(1).max(100000).default(1),
  pageSize: Joi.number().integer().min(1).max(100).default(30),
});

const entry = Joi.object({
  language_code: language,
  entity_type: Joi.string().valid(...Object.keys(service.fields)).required(),
  entity_id: Joi.string().trim().max(150).pattern(/^[\w][\w.:-]*$/).required(),
  field: Joi.string().required(),
  value: Joi.string().trim().max(10000).required(),
}).required();

function validate(schema, input) {
  const { error, value } = schema.validate(input);
  if (error) throw ApiError.badRequest('Invalid translation parameters.', error.details.map(d => ({
    field: d.path.join('.'), message: d.message,
  })));
  return value;
}

// Mounted behind adminGuard. Resolve the current role before each operation.
router.get('/', trustedAdmin('SUPER_ADMIN', 'CONTENT_ADMIN', 'VIEWER'), async (req, res) => {
  const { items, meta } = await service.list(validate(query, req.query));
  return sendSuccess(res, items, 200, meta);
});

router.put('/', trustedAdmin('SUPER_ADMIN', 'CONTENT_ADMIN'), async (req, res) => {
  return sendSuccess(res, await service.save(validate(entry, req.body), req.admin));
});

module.exports = router;
