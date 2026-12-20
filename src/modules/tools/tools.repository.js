'use strict';

const prisma = require('../../config/database');

const PRODUCT_INCLUDE = {
  category: { select: { id: true, name: true, slug: true } },
  images: { orderBy: [{ is_primary: 'desc' }, { sort_order: 'asc' }], take: 3 },
  specifications: { orderBy: { sort_order: 'asc' } },
};

const toolsRepository = {
  async findFitmentRules(toolType, { includeInactive = false } = {}) {
    const where = {};
    if (toolType) where.tool_type = toolType;
    if (!includeInactive) where.is_active = true;
    return prisma.selectorFitmentRule.findMany({
      where,
      orderBy: [{ priority: 'desc' }, { updated_at: 'desc' }],
    });
  },

  async findFitmentRuleById(id) {
    return prisma.selectorFitmentRule.findUnique({ where: { id: String(id) } });
  },

  async createFitmentRule(data) {
    return prisma.selectorFitmentRule.create({ data });
  },

  async updateFitmentRule(id, data) {
    return prisma.selectorFitmentRule.update({ where: { id: String(id) }, data });
  },

  async findActiveProductsByIds(ids) {
    if (!ids.length) return [];
    return prisma.product.findMany({
      where: { id: { in: ids }, is_active: true },
      include: PRODUCT_INCLUDE,
    });
  },

  async findActiveProducts({ category, limit = 100 } = {}) {
    const where = { is_active: true };
    if (category) {
      where.OR = [
        { category_id: category },
        { category: { slug: { equals: category, mode: 'insensitive' } } },
        { category: { name: { equals: category, mode: 'insensitive' } } },
      ];
    }
    return prisma.product.findMany({
      where,
      include: PRODUCT_INCLUDE,
      orderBy: [{ is_featured: 'desc' }, { created_at: 'desc' }],
      take: limit,
    });
  },

  async findCalculatorConfig(toolType) {
    return prisma.calculatorConfig.findUnique({
      where: { tool_type: toolType },
    });
  },

  async listCalculatorConfigs() {
    return prisma.calculatorConfig.findMany({ orderBy: { tool_type: 'asc' } });
  },

  async upsertCalculatorConfig(toolType, data) {
    const existing = await prisma.calculatorConfig.findUnique({ where: { tool_type: toolType } });
    if (existing) {
      return prisma.calculatorConfig.update({
        where: { tool_type: toolType },
        data: {
          ...data,
          version: existing.version + 1,
        },
      });
    }
    return prisma.calculatorConfig.create({
      data: {
        tool_type: toolType,
        ...data,
      },
    });
  },
};

module.exports = toolsRepository;
