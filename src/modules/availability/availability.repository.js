'use strict';

const prisma = require('../../config/database');

const AVAILABILITY_INCLUDE = {
  product: { select: { id: true, pid: true, name: true, slug: true } },
  organization: { select: { id: true, name: true, code: true, type: true, city: true, country: true } },
};

const availabilityRepository = {
  async findProductByIdOrPidOrSlug(identifier) {
    return prisma.product.findFirst({
      where: {
        is_active: true,
        OR: [{ id: String(identifier) }, { pid: String(identifier) }, { slug: String(identifier) }],
      },
      select: { id: true, pid: true, name: true, slug: true },
    });
  },

  async findByProduct(productId, region) {
    const where = { product_id: productId, is_active: true };
    if (region) where.region = { equals: region, mode: 'insensitive' };
    return prisma.productAvailability.findMany({
      where,
      include: AVAILABILITY_INCLUDE,
      orderBy: [{ organization_id: 'asc' }, { updated_at: 'desc' }],
    });
  },

  async listAvailability(filters, { skip, take }, includeInactive = false) {
    const where = {};
    if (!includeInactive) where.is_active = true;
    if (filters.product_id) where.product_id = filters.product_id;
    if (filters.region) where.region = { equals: filters.region, mode: 'insensitive' };
    if (filters.stock_status) where.stock_status = filters.stock_status;

    const [total, items] = await prisma.$transaction([
      prisma.productAvailability.count({ where }),
      prisma.productAvailability.findMany({
        where,
        include: AVAILABILITY_INCLUDE,
        orderBy: [{ updated_at: 'desc' }, { id: 'asc' }],
        skip,
        take,
      }),
    ]);
    return { total, items };
  },

  async findAvailabilityById(id) {
    return prisma.productAvailability.findUnique({
      where: { id: String(id) },
      include: AVAILABILITY_INCLUDE,
    });
  },

  async createAvailability(data) {
    return prisma.productAvailability.create({
      data,
      include: AVAILABILITY_INCLUDE,
    });
  },

  async updateAvailability(id, data) {
    return prisma.productAvailability.update({
      where: { id: String(id) },
      data,
      include: AVAILABILITY_INCLUDE,
    });
  },

  async createReport(data) {
    return prisma.availabilityReport.create({
      data,
      include: {
        organization: { select: { id: true, name: true, city: true, country: true } },
        product: { select: { id: true, pid: true, name: true } },
      },
    });
  },

  async listReports(filters, { skip, take }) {
    const where = {};
    if (filters.organization_id) where.organization_id = filters.organization_id;
    if (filters.review_status) where.review_status = filters.review_status;

    const [total, items] = await prisma.$transaction([
      prisma.availabilityReport.count({ where }),
      prisma.availabilityReport.findMany({
        where,
        include: {
          organization: { select: { id: true, name: true, code: true, city: true, country: true } },
          submitted_by: { select: { id: true, email: true, display_name: true } },
          product: { select: { id: true, pid: true, name: true } },
        },
        orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
        skip,
        take,
      }),
    ]);
    return { total, items };
  },

  async findReportById(id) {
    return prisma.availabilityReport.findUnique({
      where: { id: String(id) },
      include: {
        organization: { select: { id: true, name: true, code: true, city: true, country: true } },
        submitted_by: { select: { id: true, email: true, display_name: true } },
        product: { select: { id: true, pid: true, name: true } },
      },
    });
  },

  async updateReportReview(id, reviewStatus, applyToInventory = false) {
    return prisma.$transaction(async (tx) => {
      const report = await tx.availabilityReport.update({
        where: { id: String(id) },
        data: { review_status: reviewStatus },
        include: {
          organization: { select: { id: true, name: true, city: true, country: true } },
          product: { select: { id: true, pid: true, name: true } },
        },
      });

      if (applyToInventory && report.product_id) {
        const existing = await tx.productAvailability.findFirst({
          where: {
            product_id: report.product_id,
            organization_id: report.organization_id,
          },
        });
        const region = report.organization?.country || 'GLOBAL';
        if (existing) {
          await tx.productAvailability.update({
            where: { id: existing.id },
            data: {
              stock_status: report.stock_status,
              available_qty: report.stock_quantity,
              lead_time_label: report.lead_time || existing.lead_time_label,
              notes: report.notes || existing.notes,
              is_active: true,
            },
          });
        } else {
          await tx.productAvailability.create({
            data: {
              product_id: report.product_id,
              organization_id: report.organization_id,
              region,
              stock_status: report.stock_status,
              available_qty: report.stock_quantity,
              lead_time_days: 0,
              lead_time_label: report.lead_time || null,
              notes: report.notes || null,
              is_active: true,
            },
          });
        }
      }

      return report;
    });
  },
};

module.exports = availabilityRepository;
