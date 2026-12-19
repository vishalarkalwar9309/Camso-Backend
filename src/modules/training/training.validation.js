'use strict';

const Joi = require('joi');
const { AssetRole } = require('@prisma/client');
const ApiError = require('../../core/utils/ApiError');

const text = n => Joi.string().trim().max(n);
const id = text(100).pattern(/^[\w-]+$/);
const bool = Joi.boolean().strict();
const position = Joi.number().integer().min(0).max(2147483647);
const order = position.default(0);
const title = text(200);
const options = Joi.array().items(text(500)).min(2).max(20).unique();
const locales = schema => Joi.object().pattern(/^[a-z]{2}$/, Joi.object(schema).min(1)).default({});
const lesson = Joi.object({
  id, title: title.required(), content: text(30000).allow('', null), sort_order: order,
  document_id: id.allow(null), is_required: bool.required(), is_published: bool.default(false),
  translations: locales({ title, content: text(30000) }),
});
const question = Joi.object({
  id, prompt: text(2000).required(), options: options.required(), sort_order: order,
  correct_indices: Joi.array().items(Joi.number().integer().min(0).strict()).unique().min(1).required(),
  translations: locales({ prompt: text(2000), options }),
});
const moduleData = Joi.object({
  title: title.required(), description: text(3000).allow('', null), sort_order: order,
  allowed_roles: Joi.array().items(Joi.string().valid(...Object.values(AssetRole))).unique().default([]),
  passing_percent: Joi.number().integer().min(0).max(100).allow(null).default(null),
  allow_retry: bool.allow(null).default(null), certification_enabled: bool.default(false),
  certificate_title: title.allow('', null), translations: locales({ title, description: text(3000) }),
  lessons: Joi.array().items(lesson).max(100).required(),
  questions: Joi.array().items(question).max(100).required(),
  revision: position.min(1),
}).required();
const publication = Joi.object({ is_published: bool.required(), revision: position.min(1).required() }).required();
const progress = Joi.object({ module_id: id, position_seconds: position, duration_seconds: position, revision: position });
const submission = Joi.object({
  answers: Joi.object().pattern(/^[\w-]+$/, Joi.alternatives().try(
    Joi.string().max(10), Joi.array().items(Joi.string().max(10)).unique().min(1).max(20)
  )).min(1).max(100).required(),
  revision: position,
}).required();

function check(schema, input) {
  const { value, error } = schema.validate(input);
  if (error) throw ApiError.badRequest(error.details[0].message);
  return value;
}

module.exports = { moduleData, publication, progress, submission, check };
