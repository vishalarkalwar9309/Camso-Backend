'use strict';

const Joi = require('joi');
const { SelectorToolType, CalculatorToolType } = require('@prisma/client');
const ApiError = require('../../core/utils/ApiError');

const TOOL_CODE_MAP = new Map([
  ['PRESSURE_ADVISOR', 'PRESSURE_ADVISOR'],
  ['PRESSURE-ADVISOR', 'PRESSURE_ADVISOR'],
  ['TKPH_SELECTOR', 'TKPH_SELECTOR'],
  ['TKPH', 'TKPH_SELECTOR'],
  ['LOCS_CALCULATOR', 'LOCS_CALCULATOR'],
  ['LOCS', 'LOCS_CALCULATOR'],
  ['MHE_INTENSITY_CALCULATOR', 'MHE_INTENSITY_CALCULATOR'],
  ['MHE-INTENSITY', 'MHE_INTENSITY_CALCULATOR'],
  ['MHE_INTENSITY', 'MHE_INTENSITY_CALCULATOR'],
]);

function normalizeCalculatorCode(raw) {
  const key = String(raw || '').trim().toUpperCase();
  const mapped = TOOL_CODE_MAP.get(key);
  if (!mapped) {
    throw ApiError.badRequest(`Unsupported calculator tool code: ${raw}`);
  }
  return mapped;
}

const selectorQuerySchema = Joi.object({
  product_type: Joi.string().trim().lowercase().valid('tires', 'tracks').optional(),
  category: Joi.string().trim().max(120).optional().allow(''),
  application: Joi.string().trim().max(120).optional().allow(''),
  equipment: Joi.string().trim().max(120).optional().allow(''),
  equipment_model: Joi.string().trim().max(120).optional().allow(''),
  size: Joi.string().trim().max(120).optional().allow(''),
  width: Joi.string().trim().max(60).optional().allow(''),
  pitch: Joi.string().trim().max(60).optional().allow(''),
  links: Joi.string().trim().max(60).optional().allow(''),
  pad_width: Joi.string().trim().max(60).optional().allow(''),
  shoe_type: Joi.string().trim().max(60).optional().allow(''),
  q: Joi.string().trim().max(120).optional().allow(''),
});

const pressureAdvisorSchema = Joi.object({
  axle_load_kg: Joi.number().min(200).max(60000).required(),
  tyre_count: Joi.number().integer().min(1).max(12).required(),
  operating_speed_kmh: Joi.number().min(1).max(65).optional(),
  tyre_size: Joi.string().trim().max(80).optional().allow('', null),
  application_surface: Joi.string().trim().max(120).optional().allow('', null),
  unit: Joi.string().trim().lowercase().valid('bar', 'psi').default('bar'),
});

const tkphSchema = Joi.object({
  empty_tyre_load_t: Joi.number().min(0.2).max(80).required(),
  loaded_tyre_load_t: Joi.number().min(0.3).max(120).required(),
  cycle_distance_km: Joi.number().min(0.05).max(50).required(),
  cycles_per_hour: Joi.number().min(0.5).max(60).required(),
  ambient_temp_c: Joi.number().min(-20).max(60).required(),
  tyre_size: Joi.string().trim().max(80).optional().allow('', null),
});

const locsSchema = Joi.object({
  operating_load_kg: Joi.number().min(100).max(40000).required(),
  travel_speed_kmh: Joi.number().min(1).max(50).required(),
  haul_distance_m: Joi.number().min(5).max(10000).required(),
  equipment_class: Joi.string().trim().max(120).optional().allow('', null),
});

const mheSchema = Joi.object({
  cycles_per_shift: Joi.number().min(1).max(1000).required(),
  shift_duration_hrs: Joi.number().min(1).max(24).required(),
  surface_condition: Joi.string().trim().max(120).optional().allow('', null),
  equipment_type: Joi.string().trim().max(120).optional().allow('', null),
  rated_load_kg: Joi.number().min(50).max(100000).optional().allow(null),
  avg_distance_per_cycle_m: Joi.number().min(1).max(50000).optional().allow(null),
});

const saveHistorySchema = Joi.object({
  tool_code: Joi.string().trim().max(100).required(),
  tool_name: Joi.string().trim().max(255).optional().allow('', null),
  inputs: Joi.object().required(),
  input_summary: Joi.string().trim().max(1000).optional().allow('', null),
  result_summary: Joi.string().trim().max(1000).optional().allow('', null),
  result: Joi.object().required(),
  notes: Joi.string().trim().max(2000).optional().allow('', null),
  device_id: Joi.string().trim().max(100).optional().allow('', null),
});

const fitmentRuleCreateSchema = Joi.object({
  tool_type: Joi.string().trim().uppercase().valid(...Object.values(SelectorToolType)).required(),
  equipment_make: Joi.string().trim().max(120).optional().allow('', null),
  equipment_model: Joi.string().trim().max(120).optional().allow('', null),
  product_type: Joi.string().trim().max(50).optional().allow('', null),
  application: Joi.string().trim().max(120).optional().allow('', null),
  surface: Joi.string().trim().max(120).optional().allow('', null),
  dimensions: Joi.object().optional().allow(null),
  recommended_product_ids: Joi.array().items(Joi.string().trim().min(4)).default([]),
  notes: Joi.string().trim().max(2000).optional().allow('', null),
  priority: Joi.number().integer().min(0).max(1000).default(0),
  is_active: Joi.boolean().default(true),
});

const fitmentRuleUpdateSchema = fitmentRuleCreateSchema.fork(['tool_type'], (s) => s.optional()).min(1);

const calculatorConfigUpsertSchema = Joi.object({
  formula_configured: Joi.boolean().default(true),
  dropdown_options: Joi.object().optional().allow(null),
  bounds: Joi.object().optional().allow(null),
  coefficients: Joi.object().required(),
  safety_information: Joi.array().items(Joi.string().trim().max(500)).default([]),
  specification_notes: Joi.string().trim().max(2000).optional().allow('', null),
  is_active: Joi.boolean().default(true),
});

const CALCULATOR_SCHEMAS = {
  PRESSURE_ADVISOR: pressureAdvisorSchema,
  TKPH_SELECTOR: tkphSchema,
  LOCS_CALCULATOR: locsSchema,
  MHE_INTENSITY_CALCULATOR: mheSchema,
};

function validateSchema(schema, data) {
  const { error, value } = schema.validate(data, { abortEarly: false, stripUnknown: true });
  if (error) {
    throw ApiError.badRequest(
      'Validation failed.',
      error.details.map((d) => ({ field: d.path.join('.'), message: d.message }))
    );
  }
  return value;
}

function validate(schema, source = 'body') {
  return (req, res, next) => {
    const value = validateSchema(schema, { ...(req[source] || {}) });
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
  SelectorToolType,
  CalculatorToolType,
  normalizeCalculatorCode,
  selectorQuerySchema,
  saveHistorySchema,
  fitmentRuleCreateSchema,
  fitmentRuleUpdateSchema,
  calculatorConfigUpsertSchema,
  CALCULATOR_SCHEMAS,
  validateSchema,
  validate,
};
