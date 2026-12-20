'use strict';

const { randomUUID } = require('node:crypto');
const availabilityRepository = require('./availability.repository');
const { requireActiveBusinessPartner } = require('../../core/services/businessPartnerAccess');
const auditService = require('../../core/services/auditService');
const ApiError = require('../../core/utils/ApiError');
const { parsePagination, buildPaginationMeta } = require('../../core/utils/pagination');

const STOCK_REPORT_CONFIG = {
  status_options: ['IN_STOCK', 'LOW_STOCK', 'OUT_OF_STOCK', 'MADE_TO_ORDER'],
  location_options: ['Central Warehouse', 'Regional Hub', 'Dealer Yard'],
  required_fields: ['product_name', 'stock_status', 'stock_quantity'],
  notes: 'Submit local inventory counts and estimated restock lead times for distributor/central visibility.',
};

const STOCK_LABELS = {
  IN_STOCK: 'In Stock',
  LOW_STOCK: 'Low Stock',
  OUT_OF_STOCK: 'Out of Stock',
  MADE_TO_ORDER: 'Made to Order',
};

function formatLeadTime(row) {
  if (row.lead_time_label) return row.lead_time_label;
  if (typeof row.lead_time_days === 'number' && row.lead_time_days > 0) {
    return `${row.lead_time_days} business days`;
  }
  return row.stock_status === 'IN_STOCK' ? 'Immediate dispatch' : 'Lead time on request';
}

function summarizeProductAvailability(product, rows) {
  if (!rows || rows.length === 0) return null;

  const central = rows.find((r) => !r.organization_id) || rows[0];
  const totalQty = rows.reduce((sum, r) => sum + (r.available_qty || 0), 0);
  const rank = { IN_STOCK: 1, LOW_STOCK: 2, MADE_TO_ORDER: 3, OUT_OF_STOCK: 4 };
  const bestRow = [...rows].sort((a, b) => (rank[a.stock_status] || 9) - (rank[b.stock_status] || 9))[0];

  const distributors = rows
    .filter((r) => r.organization)
    .map((r) => ({
      distributor_id: r.organization.id,
      distributor_name: r.organization.name,
      city: r.organization.city,
      country: r.organization.country,
      stock_status: r.stock_status,
      stock_quantity: r.available_qty,
      lead_time: formatLeadTime(r),
    }));

  const latestUpdated = rows.reduce(
    (latest, r) => (!latest || r.updated_at > latest ? r.updated_at : latest),
    null
  );

  return {
    product_id: product.id,
    pid: product.pid,
    product_name: product.name,
    stock_status: bestRow.stock_status,
    stock_label: STOCK_LABELS[bestRow.stock_status] || bestRow.stock_status,
    stock_quantity: central.organization_id ? totalQty : central.available_qty,
    lead_time: formatLeadTime(bestRow),
    last_updated: latestUpdated,
    distributors,
  };
}

function formatReport(report) {
  return {
    id: report.id,
    reference: report.reference,
    organization_id: report.organization_id,
    organization: report.organization || null,
    submitted_by: report.submitted_by || null,
    product_id: report.product_id,
    product_name: report.product_name,
    product_code: report.product_code || report.product?.pid || null,
    stock_status: report.stock_status,
    stock_quantity: report.stock_quantity,
    lead_time: report.lead_time,
    location: report.location,
    notes: report.notes,
    review_status: report.review_status,
    submitted_at: report.created_at,
    created_at: report.created_at,
    updated_at: report.updated_at,
  };
}

const availabilityService = {
  getStockReportConfig() {
    return STOCK_REPORT_CONFIG;
  },

  async listRestrictedAvailability(query) {
    const { page, pageSize, skip, take } = parsePagination(query);
    const { total, items } = await availabilityRepository.listAvailability(
      {
        product_id: query.product_id,
        region: query.region,
        stock_status: query.stock_status,
      },
      { skip, take },
      false
    );
    return {
      items: items.map((row) => ({
        id: row.id,
        product_id: row.product_id,
        product: row.product,
        organization_id: row.organization_id,
        organization: row.organization,
        region: row.region,
        stock_status: row.stock_status,
        stock_label: STOCK_LABELS[row.stock_status] || row.stock_status,
        available_qty: row.available_qty,
        lead_time_days: row.lead_time_days,
        lead_time: formatLeadTime(row),
        updated_at: row.updated_at,
      })),
      pagination: buildPaginationMeta(page, pageSize, total),
    };
  },

  async getProductAvailability(identifier, region) {
    const product = await availabilityRepository.findProductByIdOrPidOrSlug(identifier);
    if (!product) {
      throw ApiError.notFound('Product not found.');
    }
    const rows = await availabilityRepository.findByProduct(product.id, region);
    const summary = summarizeProductAvailability(product, rows);
    if (!summary) {
      throw ApiError.notFound('Availability data is not configured for this product yet.');
    }
    return summary;
  },

  async submitDealerStockReport(businessUser, payload) {
    const partner = await requireActiveBusinessPartner(businessUser, ['DEALER', 'DISTRIBUTOR']);

    let resolvedProductId = null;
    let resolvedCode = payload.product_code || null;
    if (payload.product_id) {
      const product = await availabilityRepository.findProductByIdOrPidOrSlug(payload.product_id);
      if (product) {
        resolvedProductId = product.id;
        if (!resolvedCode) resolvedCode = product.pid;
      }
    }

    const reference = `STK-${new Date().getUTCFullYear()}-${randomUUID().slice(0, 6).toUpperCase()}`;
    const report = await availabilityRepository.createReport({
      reference,
      organization_id: partner.organization_id,
      submitted_by_id: partner.id,
      product_id: resolvedProductId,
      product_name: payload.product_name,
      product_code: resolvedCode,
      stock_status: payload.stock_status,
      stock_quantity: payload.stock_quantity,
      lead_time: payload.lead_time || null,
      location: payload.location || partner.organization?.city || null,
      notes: payload.notes || null,
      review_status: 'RECEIVED',
    });

    return {
      ...formatReport(report),
      message: 'Stock report submitted and queued for regional distributor visibility.',
    };
  },

  async listOrgStockReports(businessUser, query) {
    const partner = await requireActiveBusinessPartner(businessUser, ['DEALER', 'DISTRIBUTOR']);
    const { page, pageSize, skip, take } = parsePagination(query);
    const { total, items } = await availabilityRepository.listReports(
      { organization_id: partner.organization_id },
      { skip, take }
    );
    return {
      reports: items.map(formatReport),
      pagination: buildPaginationMeta(page, pageSize, total),
    };
  },

  // --- Admin ---

  async adminListAvailability(query) {
    const { page, pageSize, skip, take } = parsePagination(query);
    const { total, items } = await availabilityRepository.listAvailability(query, { skip, take }, true);
    return { items, pagination: buildPaginationMeta(page, pageSize, total) };
  },

  async adminCreateAvailability(payload, admin, auditContext = {}) {
    const product = await availabilityRepository.findProductByIdOrPidOrSlug(payload.product_id);
    if (!product) throw ApiError.notFound('Product not found.');

    const created = await availabilityRepository.createAvailability({
      ...payload,
      product_id: product.id,
      organization_id: payload.organization_id || null,
    });

    await auditService.record({
      ...auditContext,
      actor_id: admin.id,
      actor_email: admin.email,
      action: 'CREATE',
      entity_type: 'PRODUCT_AVAILABILITY',
      entity_id: created.id,
      after: payload,
    });

    return created;
  },

  async adminUpdateAvailability(id, payload, admin, auditContext = {}) {
    const existing = await availabilityRepository.findAvailabilityById(id);
    if (!existing) throw ApiError.notFound('Availability record not found.');

    const updated = await availabilityRepository.updateAvailability(id, {
      ...payload,
      organization_id: payload.organization_id === '' ? null : payload.organization_id,
    });

    await auditService.record({
      ...auditContext,
      actor_id: admin.id,
      actor_email: admin.email,
      action: 'UPDATE',
      entity_type: 'PRODUCT_AVAILABILITY',
      entity_id: id,
      before: existing,
      after: payload,
    });

    return updated;
  },

  async adminDeactivateAvailability(id, admin, auditContext = {}) {
    const existing = await availabilityRepository.findAvailabilityById(id);
    if (!existing) throw ApiError.notFound('Availability record not found.');

    const updated = await availabilityRepository.updateAvailability(id, { is_active: false });
    await auditService.record({
      ...auditContext,
      actor_id: admin.id,
      actor_email: admin.email,
      action: 'DELETE',
      entity_type: 'PRODUCT_AVAILABILITY',
      entity_id: id,
      before: { is_active: existing.is_active },
      after: { is_active: false },
    });
    return updated;
  },

  async adminListReports(query) {
    const { page, pageSize, skip, take } = parsePagination(query);
    const { total, items } = await availabilityRepository.listReports(
      { review_status: query.review_status },
      { skip, take }
    );
    return { reports: items.map(formatReport), pagination: buildPaginationMeta(page, pageSize, total) };
  },

  async adminReviewReport(id, { review_status, apply_to_inventory }, admin, auditContext = {}) {
    const existing = await availabilityRepository.findReportById(id);
    if (!existing) throw ApiError.notFound('Availability report not found.');

    const updated = await availabilityRepository.updateReportReview(id, review_status, apply_to_inventory);
    await auditService.record({
      ...auditContext,
      actor_id: admin.id,
      actor_email: admin.email,
      action: 'STATUS_CHANGE',
      entity_type: 'AVAILABILITY_REPORT',
      entity_id: id,
      before: { review_status: existing.review_status },
      after: { review_status, apply_to_inventory },
    });

    return formatReport(updated);
  },
};

module.exports = availabilityService;
