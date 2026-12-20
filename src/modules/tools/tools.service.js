'use strict';

const toolsRepository = require('./tools.repository');
const calculationsService = require('../calculations/calculations.service');
const auditService = require('../../core/services/auditService');
const ApiError = require('../../core/utils/ApiError');
const {
  DEFAULT_COEFFICIENTS,
  calculatePressureAdvisor,
  calculateTkph,
  calculateLocs,
  calculateMheIntensity,
} = require('./tools.formulas');
const {
  normalizeCalculatorCode,
  CALCULATOR_SCHEMAS,
  validateSchema,
} = require('./tools.validation');

function formatProduct(p) {
  const primaryImg = (p.images || []).find((i) => i.is_primary) || (p.images || [])[0];
  return {
    id: p.id,
    pid: p.pid,
    name: p.name,
    slug: p.slug,
    description: p.description,
    category_id: p.category_id,
    category_name: p.category?.name || null,
    is_featured: p.is_featured,
    key_features: p.key_features || [],
    applications: p.applications || [],
    compatible_equipment: p.compatible_equipment || [],
    image_url: primaryImg?.url || null,
    images: p.images || [],
    specifications: p.specifications || [],
  };
}

function normalizeMeasure(val) {
  return String(val || '').toLowerCase().replace(/\s+/g, '').replace(/mm/g, '');
}

function productHasSpec(product, keys, targetVal) {
  const target = normalizeMeasure(targetVal);
  return (product.specifications || []).some((s) => {
    const k = String(s.spec_key || '').toLowerCase().trim();
    if (!keys.includes(k)) return false;
    const v = normalizeMeasure(s.spec_value);
    return v === target || v.includes(target);
  });
}

function isTrackProduct(p) {
  const cat = String(p.category?.name || '').toLowerCase();
  const name = String(p.name || '').toLowerCase();
  return cat.includes('track') || name.includes('track') || String(p.pid || '').toUpperCase().startsWith('CTL');
}

function isTireProduct(p) {
  return !isTrackProduct(p);
}

function ruleMatches(rule, criteria) {
  if (criteria.product_type && rule.product_type && rule.product_type.toLowerCase() !== criteria.product_type.toLowerCase()) {
    return false;
  }
  if (criteria.application && rule.application && rule.application.toLowerCase() !== criteria.application.toLowerCase()) {
    return false;
  }
  const eq = criteria.equipment || criteria.equipment_model;
  if (eq && rule.equipment_model && !rule.equipment_model.toLowerCase().includes(eq.toLowerCase())) {
    return false;
  }
  const dims = rule.dimensions || {};
  if (criteria.width && dims.width && normalizeMeasure(dims.width) !== normalizeMeasure(criteria.width)) {
    return false;
  }
  if (criteria.pitch && dims.pitch && normalizeMeasure(dims.pitch) !== normalizeMeasure(criteria.pitch)) {
    return false;
  }
  if (criteria.links && dims.links && normalizeMeasure(dims.links) !== normalizeMeasure(criteria.links)) {
    return false;
  }
  if (criteria.pad_width && dims.pad_width && normalizeMeasure(dims.pad_width) !== normalizeMeasure(criteria.pad_width)) {
    return false;
  }
  if (criteria.shoe_type && dims.shoe_type && !String(dims.shoe_type).toLowerCase().includes(criteria.shoe_type.toLowerCase())) {
    return false;
  }
  if (criteria.size && dims.size && !normalizeMeasure(dims.size).includes(normalizeMeasure(criteria.size))) {
    return false;
  }
  return true;
}

const toolsService = {
  async runProductSelector(criteria) {
    const rules = await toolsRepository.findFitmentRules('PRODUCT_SELECTOR');
    const matchedIds = new Set();
    for (const rule of rules) {
      if (ruleMatches(rule, criteria)) {
        (rule.recommended_product_ids || []).forEach((id) => matchedIds.add(id));
      }
    }

    const [ruleProducts, catalogue] = await Promise.all([
      toolsRepository.findActiveProductsByIds([...matchedIds]),
      toolsRepository.findActiveProducts({ category: criteria.category }),
    ]);

    const eq = (criteria.equipment || criteria.equipment_model || '').toLowerCase().trim();
    const size = (criteria.size || '').toLowerCase().trim();
    const app = (criteria.application || '').toLowerCase().trim();

    const filtered = catalogue.filter((p) => {
      if (criteria.product_type === 'tires' && !isTireProduct(p)) return false;
      if (criteria.product_type === 'tracks' && !isTrackProduct(p)) return false;
      if (app && !(p.applications || []).some((a) => a.toLowerCase() === app)) return false;
      if (eq && !(p.compatible_equipment || []).some((e) => e.toLowerCase().includes(eq))) return false;
      if (size) {
        const hasSize =
          (p.specifications || []).some((s) => String(s.spec_value || '').toLowerCase().includes(size)) ||
          p.name.toLowerCase().includes(size) ||
          p.pid.toLowerCase().includes(size);
        if (!hasSize) return false;
      }
      return true;
    });

    const seen = new Set();
    const combined = [];
    for (const p of [...ruleProducts, ...filtered]) {
      if (!seen.has(p.id)) {
        seen.add(p.id);
        combined.push(formatProduct(p));
      }
    }
    return combined;
  },

  async runReverseTrackSelector(criteria) {
    const rules = await toolsRepository.findFitmentRules('REVERSE_TRACK');
    const matchedIds = new Set();
    for (const rule of rules) {
      if (ruleMatches(rule, criteria)) {
        (rule.recommended_product_ids || []).forEach((id) => matchedIds.add(id));
      }
    }

    const [ruleProducts, catalogue] = await Promise.all([
      toolsRepository.findActiveProductsByIds([...matchedIds]),
      toolsRepository.findActiveProducts(),
    ]);

    const eq = (criteria.equipment || criteria.equipment_model || '').toLowerCase().trim();
    const q = (criteria.q || '').toLowerCase().trim();

    const filtered = catalogue.filter((p) => {
      if (!isTrackProduct(p)) return false;
      if (eq && !(p.compatible_equipment || []).some((e) => e.toLowerCase().includes(eq))) return false;
      if (criteria.width && !productHasSpec(p, ['width'], criteria.width)) return false;
      if (criteria.pitch && !productHasSpec(p, ['pitch'], criteria.pitch)) return false;
      if (criteria.links && !productHasSpec(p, ['links'], criteria.links)) return false;
      if (q) {
        const hay = `${p.name} ${p.pid} ${p.description || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const seen = new Set();
    const combined = [];
    for (const p of [...ruleProducts, ...filtered]) {
      if (!seen.has(p.id)) {
        seen.add(p.id);
        combined.push(formatProduct(p));
      }
    }
    return combined;
  },

  async runRubberPadSelector(criteria) {
    const rules = await toolsRepository.findFitmentRules('RUBBER_PAD');
    const matchedIds = new Set();
    for (const rule of rules) {
      if (ruleMatches(rule, criteria)) {
        (rule.recommended_product_ids || []).forEach((id) => matchedIds.add(id));
      }
    }

    const [ruleProducts, catalogue] = await Promise.all([
      toolsRepository.findActiveProductsByIds([...matchedIds]),
      toolsRepository.findActiveProducts(),
    ]);

    const eq = (criteria.equipment || criteria.equipment_model || '').toLowerCase().trim();
    const q = (criteria.q || '').toLowerCase().trim();

    const filtered = catalogue.filter((p) => {
      const hasPadAttr =
        String(p.category?.name || '').toLowerCase().includes('pad') ||
        p.name.toLowerCase().includes('pad') ||
        (p.key_features || []).some((f) => f.toLowerCase().includes('rubber pad')) ||
        (p.specifications || []).some((s) => String(s.spec_key || '').toLowerCase().includes('pad'));
      if (!hasPadAttr) return false;
      if (eq && !(p.compatible_equipment || []).some((e) => e.toLowerCase().includes(eq))) return false;
      if (criteria.pad_width && !productHasSpec(p, ['pad width', 'width'], criteria.pad_width)) return false;
      if (criteria.shoe_type && !productHasSpec(p, ['shoe type'], criteria.shoe_type)) return false;
      if (q) {
        const hay = `${p.name} ${p.pid} ${p.description || ''} ${(p.key_features || []).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const seen = new Set();
    const combined = [];
    for (const p of [...ruleProducts, ...filtered]) {
      if (!seen.has(p.id)) {
        seen.add(p.id);
        combined.push(formatProduct(p));
      }
    }
    return combined;
  },

  async getCalculatorConfig(rawCode) {
    const toolType = normalizeCalculatorCode(rawCode);
    const dbConfig = await toolsRepository.findCalculatorConfig(toolType);
    const defaults = DEFAULT_COEFFICIENTS[toolType];

    return {
      tool_type: toolType,
      formula_configured: dbConfig ? dbConfig.formula_configured && dbConfig.is_active : true,
      dropdown_options: dbConfig?.dropdown_options || defaults.dropdown_options || {},
      bounds: dbConfig?.bounds || defaults.bounds || {},
      safety_information: dbConfig?.safety_information?.length
        ? dbConfig.safety_information
        : defaults.safety_information || [],
      specification_notes:
        dbConfig?.specification_notes || 'CEAT CAMSO reference engineering parameters.',
      version: dbConfig?.version || 1,
    };
  },

  async executeCalculator(rawCode, rawInputs) {
    const toolType = normalizeCalculatorCode(rawCode);
    const validatedInputs = validateSchema(CALCULATOR_SCHEMAS[toolType], rawInputs || {});
    const dbConfig = await toolsRepository.findCalculatorConfig(toolType);

    if (dbConfig && (!dbConfig.is_active || !dbConfig.formula_configured)) {
      throw ApiError.notImplemented(`${toolType} formula service is temporarily disabled.`);
    }

    let result;
    if (toolType === 'PRESSURE_ADVISOR') {
      result = calculatePressureAdvisor(validatedInputs, dbConfig || {});
    } else if (toolType === 'TKPH_SELECTOR') {
      result = calculateTkph(validatedInputs, dbConfig || {});
    } else if (toolType === 'LOCS_CALCULATOR') {
      result = calculateLocs(validatedInputs, dbConfig || {});
    } else {
      result = calculateMheIntensity(validatedInputs, dbConfig || {});
    }

    // Optionally attach up to 3 relevant active products from catalogue
    try {
      const products = await toolsRepository.findActiveProducts({ limit: 15 });
      const sizeHint = String(validatedInputs.tyre_size || '').toLowerCase();
      const matched = sizeHint
        ? products.filter((p) => `${p.name} ${p.pid}`.toLowerCase().includes(sizeHint))
        : products.filter(isTireProduct);
      result.recommended_products = matched.slice(0, 3).map(formatProduct);
    } catch (_) {
      result.recommended_products = [];
    }

    return result;
  },

  async listCalculationHistory(principal, query) {
    const { items, pagination } = await calculationsService.getCalculations(principal, query);
    const entries = items.map((item) => ({
      id: item.id,
      tool_code: item.calculation_type,
      tool_name: item.title || item.calculation_type,
      created_at: item.created_at,
      inputs: item.inputs,
      input_summary: item.results?.input_summary || '',
      result_summary: item.results?.result_summary || '',
      result: item.results?.result || item.results,
    }));
    return { entries, pagination };
  },

  async saveCalculationHistory(principal, payload) {
    const toolType = normalizeCalculatorCode(payload.tool_code);
    const created = await calculationsService.saveCalculation(principal, {
      calculation_type: toolType,
      title: payload.tool_name || toolType,
      inputs: payload.inputs,
      results: {
        input_summary: payload.input_summary || '',
        result_summary: payload.result_summary || '',
        result: payload.result,
      },
      notes: payload.notes || null,
      device_id: payload.device_id || undefined,
    });

    return {
      id: created.id,
      tool_code: created.calculation_type,
      tool_name: created.title || toolType,
      created_at: created.created_at,
      inputs: created.inputs,
      input_summary: payload.input_summary || '',
      result_summary: payload.result_summary || '',
      result: payload.result,
    };
  },

  // --- Admin Tools CMS ---

  async adminListFitmentRules(query) {
    return toolsRepository.findFitmentRules(query.tool_type, { includeInactive: true });
  },

  async adminCreateFitmentRule(payload, admin, auditContext = {}) {
    const created = await toolsRepository.createFitmentRule(payload);
    await auditService.record({
      ...auditContext,
      actor_id: admin.id,
      actor_email: admin.email,
      action: 'CREATE',
      entity_type: 'SELECTOR_FITMENT_RULE',
      entity_id: created.id,
      after: payload,
    });
    return created;
  },

  async adminUpdateFitmentRule(id, payload, admin, auditContext = {}) {
    const existing = await toolsRepository.findFitmentRuleById(id);
    if (!existing) throw ApiError.notFound('Fitment rule not found.');
    const updated = await toolsRepository.updateFitmentRule(id, payload);
    await auditService.record({
      ...auditContext,
      actor_id: admin.id,
      actor_email: admin.email,
      action: 'UPDATE',
      entity_type: 'SELECTOR_FITMENT_RULE',
      entity_id: id,
      before: existing,
      after: payload,
    });
    return updated;
  },

  async adminDeleteFitmentRule(id, admin, auditContext = {}) {
    const existing = await toolsRepository.findFitmentRuleById(id);
    if (!existing) throw ApiError.notFound('Fitment rule not found.');
    const updated = await toolsRepository.updateFitmentRule(id, { is_active: false });
    await auditService.record({
      ...auditContext,
      actor_id: admin.id,
      actor_email: admin.email,
      action: 'DELETE',
      entity_type: 'SELECTOR_FITMENT_RULE',
      entity_id: id,
      before: { is_active: existing.is_active },
      after: { is_active: false },
    });
    return updated;
  },

  async adminListCalculatorConfigs() {
    const rows = await toolsRepository.listCalculatorConfigs();
    const byType = new Map(rows.map((r) => [r.tool_type, r]));
    return Object.keys(DEFAULT_COEFFICIENTS).map((toolType) => {
      const dbRow = byType.get(toolType);
      const defaults = DEFAULT_COEFFICIENTS[toolType];
      return {
        tool_type: toolType,
        id: dbRow?.id || null,
        formula_configured: dbRow ? dbRow.formula_configured : true,
        is_active: dbRow ? dbRow.is_active : true,
        version: dbRow?.version || 1,
        dropdown_options: dbRow?.dropdown_options || defaults.dropdown_options || {},
        bounds: dbRow?.bounds || defaults.bounds || {},
        coefficients: dbRow?.coefficients || defaults,
        safety_information: dbRow?.safety_information || defaults.safety_information || [],
        specification_notes: dbRow?.specification_notes || 'Default engineering baseline.',
        updated_at: dbRow?.updated_at || null,
      };
    });
  },

  async adminUpsertCalculatorConfig(rawCode, payload, admin, auditContext = {}) {
    const toolType = normalizeCalculatorCode(rawCode);
    const updated = await toolsRepository.upsertCalculatorConfig(toolType, payload);
    await auditService.record({
      ...auditContext,
      actor_id: admin.id,
      actor_email: admin.email,
      action: 'UPDATE',
      entity_type: 'CALCULATOR_CONFIG',
      entity_id: updated.id,
      after: payload,
    });
    return updated;
  },
};

module.exports = toolsService;
