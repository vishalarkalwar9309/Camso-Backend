'use strict';

const Joi = require('joi');
const { AssetType, AssetRole } = require('@prisma/client');
const ApiError = require('../../core/utils/ApiError');

const aliases = new Map([
  ['LOGOS', 'LOGO'], ['MARKETING', 'MARKETING_ASSET'], ['CAMPAIGN', 'CAMPAIGN_MATERIAL'],
  ['PRESENTATION', 'SALES_PRESENTATION'],
]);
const type = Joi.string().valid(...Object.values(AssetType));
const list = Joi.object({
  category: Joi.string().trim().uppercase().valid(...Object.values(AssetType), ...aliases.keys()),
  q: Joi.string().trim().max(100).allow(''),
  page: Joi.number().integer().min(1).max(100000),
  pageSize: Joi.number().integer().min(1).max(100),
});
const edit = Joi.object({
  title: Joi.string().trim().max(160),
  description: Joi.string().trim().max(2000).allow('', null),
  asset_type: type,
  is_public: Joi.boolean().strict(),
  allowed_roles: Joi.array().items(Joi.string().valid(...Object.values(AssetRole))).unique().max(4),
}).min(1).required();
const create = edit.fork(['title', 'asset_type'], schema => schema.required());
const publication = Joi.object({ is_published: Joi.boolean().strict().required() }).required();

function validate(schema, input) {
  const { value, error } = schema.validate(input);
  if (error) throw ApiError.badRequest(error.details[0].message);
  if (aliases.has(value.category)) value.category = aliases.get(value.category);
  return value;
}

function checkVisibility(asset) {
  if (asset.is_public && (asset.asset_type !== 'LOGO' || asset.allowed_roles?.length)) {
    throw ApiError.badRequest('Only logos without restricted roles may be public.');
  }
  if (asset.is_published && (!asset.media_asset_id || (!asset.is_public && !asset.allowed_roles.length))) {
    throw ApiError.badRequest('Upload a file and select an audience before publishing.');
  }
}

function validateFile(file) {
  const b = file?.buffer;
  const matches = {
    'application/pdf': () => b.subarray(0, 5).toString() === '%PDF-',
    'image/png': () => b.subarray(0, 8).toString('hex') === '89504e470d0a1a0a',
    'image/jpeg': () => b.subarray(0, 3).toString('hex') === 'ffd8ff',
    'image/webp': () => b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP',
  };
  if (!b || !matches[file.mimetype]?.()) throw ApiError.badRequest('Expected a PDF, PNG, JPEG or WebP file.');
}

module.exports = { validate, list, edit, create, publication, checkVisibility, validateFile };
