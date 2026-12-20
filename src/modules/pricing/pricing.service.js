'use strict';

const { randomUUID } = require('node:crypto');
const pricingRepository = require('./pricing.repository');
const { requireActiveBusinessPartner } = require('../../core/services/businessPartnerAccess');
const auditService = require('../../core/services/auditService');
const fcmService = require('../../core/services/fcmService');
const storage = require('../../core/utils/supabaseStorage');
const mediaRepo = require('../../core/repositories/mediaAsset.repository');
const ApiError = require('../../core/utils/ApiError');
const { parsePagination, buildPaginationMeta } = require('../../core/utils/pagination');

function formatUpdate(row) {
  const unitPrice = row.unit_price != null ? parseFloat(row.unit_price) : null;
  const previousPrice = row.previous_price != null ? parseFloat(row.previous_price) : null;
  return {
    id: row.id,
    product_id: row.product_id,
    product_name: row.product_name,
    product_code: row.product_code || row.product?.pid || null,
    title: row.title,
    region: row.region,
    country_code: row.country_code,
    currency: row.currency,
    unit_price: unitPrice,
    previous_price: previousPrice,
    formatted_price: row.formatted_price || (unitPrice != null ? `${row.currency} ${unitPrice.toFixed(2)}` : null),
    effective_date: row.effective_date,
    expiry_date: row.expiry_date,
    change_summary: row.change_summary,
    notes: row.notes,
    items: row.items || null,
    is_confirmed: row.is_confirmed,
    status: row.status,
    is_published: row.is_published,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function formatSheet(row, isAdmin = false) {
  const file = row.media_asset;
  const downloadPath = isAdmin
    ? `/api/v1/admin/pricing/sheets/${row.id}/preview`
    : `/api/v1/distributor/price-sheets/${row.id}/download`;

  return {
    id: row.id,
    title: row.title,
    description: row.description || '',
    region: row.region,
    currency: row.currency,
    effective_date: row.effective_date,
    format: row.format,
    file_size_bytes: file?.size_bytes ?? null,
    file_name: file?.filename ?? null,
    download_url: file ? downloadPath : null,
    is_authorized: true,
    allowed_roles: isAdmin ? row.allowed_roles : undefined,
    is_published: isAdmin ? row.is_published : undefined,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

const pricingService = {
  async listPartnerUpdates(businessUser, query) {
    await requireActiveBusinessPartner(businessUser, ['DISTRIBUTOR', 'DEALER']);
    const { page, pageSize, skip, take } = parsePagination(query);
    const { total, items } = await pricingRepository.listUpdates(query, { skip, take }, false);
    return {
      updates: items.map(formatUpdate),
      pagination: buildPaginationMeta(page, pageSize, total),
    };
  },

  async getPartnerUpdateById(businessUser, id) {
    await requireActiveBusinessPartner(businessUser, ['DISTRIBUTOR', 'DEALER']);
    const row = await pricingRepository.findUpdateById(id, false);
    if (!row) throw ApiError.notFound('Pricing update not found.');
    return formatUpdate(row);
  },

  async listPartnerSheets(businessUser, query) {
    const partner = await requireActiveBusinessPartner(businessUser, ['DISTRIBUTOR']);
    const { page, pageSize, skip, take } = parsePagination(query);
    const { total, items } = await pricingRepository.listSheets(query, { skip, take }, partner.role, false);
    return {
      price_sheets: items.map((s) => formatSheet(s, false)),
      pagination: buildPaginationMeta(page, pageSize, total),
    };
  },

  async downloadPartnerSheet(businessUser, id) {
    const partner = await requireActiveBusinessPartner(businessUser, ['DISTRIBUTOR']);
    const sheet = await pricingRepository.findSheetById(id, partner.role, false);
    if (!sheet || !sheet.media_asset?.url) {
      throw ApiError.notFound('Price sheet unavailable.');
    }
    return {
      download_url: await storage.createSignedDownloadUrl(sheet.media_asset.url, 60),
      file_name: sheet.media_asset.filename,
      mime_type: sheet.media_asset.mime_type,
      file_size_bytes: sheet.media_asset.size_bytes,
      expires_in: 60,
    };
  },

  // --- Admin ---

  async adminListUpdates(query) {
    const { page, pageSize, skip, take } = parsePagination(query);
    const { total, items } = await pricingRepository.listUpdates(query, { skip, take }, true);
    return { updates: items.map(formatUpdate), pagination: buildPaginationMeta(page, pageSize, total) };
  },

  async adminCreateUpdate(payload, admin, auditContext = {}) {
    const { notify, ...data } = payload;
    const created = await pricingRepository.createUpdate({
      ...data,
      product_id: data.product_id || null,
    });

    await auditService.record({
      ...auditContext,
      actor_id: admin.id,
      actor_email: admin.email,
      action: 'CREATE',
      entity_type: 'PRICING_UPDATE',
      entity_id: created.id,
      after: data,
    });

    if (notify && created.is_published) {
      try {
        const tokens = await pricingRepository.findDistributorDeviceTokens();
        if (tokens.length > 0) {
          await fcmService.sendMulticastNotification({
            tokens,
            title: `Pricing Update: ${created.title}`,
            body: created.change_summary || `${created.product_name} (${created.region})`,
            data: { type: 'PRICING_UPDATE', pricing_update_id: created.id },
          });
        }
      } catch (_) {}
    }

    return formatUpdate(created);
  },

  async adminUpdateUpdate(id, payload, admin, auditContext = {}) {
    const existing = await pricingRepository.findUpdateById(id, true);
    if (!existing) throw ApiError.notFound('Pricing update not found.');

    const { notify, ...data } = payload;
    const updated = await pricingRepository.updateUpdate(id, {
      ...data,
      product_id: data.product_id === '' ? null : data.product_id,
    });

    await auditService.record({
      ...auditContext,
      actor_id: admin.id,
      actor_email: admin.email,
      action: 'UPDATE',
      entity_type: 'PRICING_UPDATE',
      entity_id: id,
      before: existing,
      after: data,
    });

    if (notify && updated.is_published) {
      try {
        const tokens = await pricingRepository.findDistributorDeviceTokens();
        if (tokens.length > 0) {
          await fcmService.sendMulticastNotification({
            tokens,
            title: `Pricing Update: ${updated.title}`,
            body: updated.change_summary || `${updated.product_name} (${updated.region})`,
            data: { type: 'PRICING_UPDATE', pricing_update_id: updated.id },
          });
        }
      } catch (_) {}
    }

    return formatUpdate(updated);
  },

  async adminDeleteUpdate(id, admin, auditContext = {}) {
    const existing = await pricingRepository.findUpdateById(id, true);
    if (!existing) throw ApiError.notFound('Pricing update not found.');

    await pricingRepository.updateUpdate(id, { deleted_at: new Date(), is_published: false });
    await auditService.record({
      ...auditContext,
      actor_id: admin.id,
      actor_email: admin.email,
      action: 'DELETE',
      entity_type: 'PRICING_UPDATE',
      entity_id: id,
      before: { is_published: existing.is_published },
      after: { deleted: true },
    });

    return { id, deleted: true };
  },

  async adminListSheets(query) {
    const { page, pageSize, skip, take } = parsePagination(query);
    const { total, items } = await pricingRepository.listSheets(query, { skip, take }, null, true);
    return { price_sheets: items.map((s) => formatSheet(s, true)), pagination: buildPaginationMeta(page, pageSize, total) };
  },

  async adminCreateSheet(payload, admin, auditContext = {}) {
    if (payload.is_published) {
      throw ApiError.badRequest('Upload a price sheet file before publishing.');
    }
    const created = await pricingRepository.createSheet(payload);
    await auditService.record({
      ...auditContext,
      actor_id: admin.id,
      actor_email: admin.email,
      action: 'CREATE',
      entity_type: 'PRICE_SHEET',
      entity_id: created.id,
      after: payload,
    });
    return formatSheet(created, true);
  },

  async adminUploadSheetFile(id, file, admin, auditContext = {}) {
    const existing = await pricingRepository.findSheetById(id, null, true);
    if (!existing) throw ApiError.notFound('Price sheet not found.');

    const uploadResult = await storage.uploadFileToSupabase({
      file,
      folder: `pricing-sheets/${randomUUID()}`,
    });
    if (!mediaRepo.isPricingSheetUrl(uploadResult.url)) {
      throw ApiError.internal('Private pricing-sheets storage required.');
    }

    const updated = await pricingRepository.replaceSheetMedia(id, {
      url: uploadResult.url,
      filename: (file.originalname || uploadResult.filename).slice(0, 255),
      mime_type: file.mimetype || uploadResult.mimetype,
      size_bytes: file.size ?? uploadResult.size,
      uploaded_by_admin_id: admin.id,
    });

    await auditService.record({
      ...auditContext,
      actor_id: admin.id,
      actor_email: admin.email,
      action: 'UPDATE',
      entity_type: 'PRICE_SHEET',
      entity_id: id,
      details: { filename: updated.media_asset?.filename },
    });

    return formatSheet(updated, true);
  },

  async adminUpdateSheet(id, payload, admin, auditContext = {}) {
    const existing = await pricingRepository.findSheetById(id, null, true);
    if (!existing) throw ApiError.notFound('Price sheet not found.');
    if (payload.is_published && !existing.media_asset_id) {
      throw ApiError.badRequest('Upload a file before publishing a price sheet.');
    }

    const updated = await pricingRepository.updateSheet(id, payload);
    await auditService.record({
      ...auditContext,
      actor_id: admin.id,
      actor_email: admin.email,
      action: payload.is_published === true ? 'PUBLISH' : payload.is_published === false ? 'UNPUBLISH' : 'UPDATE',
      entity_type: 'PRICE_SHEET',
      entity_id: id,
      before: { is_published: existing.is_published },
      after: payload,
    });
    return formatSheet(updated, true);
  },

  async adminPreviewSheet(id) {
    const sheet = await pricingRepository.findSheetById(id, null, true);
    if (!sheet || !sheet.media_asset?.url) throw ApiError.notFound('Price sheet file unavailable.');
    return {
      download_url: await storage.createSignedDownloadUrl(sheet.media_asset.url, 60),
      file_name: sheet.media_asset.filename,
      mime_type: sheet.media_asset.mime_type,
      file_size_bytes: sheet.media_asset.size_bytes,
      expires_in: 60,
    };
  },

  async adminDeleteSheet(id, admin, auditContext = {}) {
    const existing = await pricingRepository.findSheetById(id, null, true);
    if (!existing) throw ApiError.notFound('Price sheet not found.');
    await pricingRepository.updateSheet(id, { deleted_at: new Date(), is_published: false });
    await auditService.record({
      ...auditContext,
      actor_id: admin.id,
      actor_email: admin.email,
      action: 'DELETE',
      entity_type: 'PRICE_SHEET',
      entity_id: id,
      before: { is_published: existing.is_published },
      after: { deleted: true },
    });
    return { id, deleted: true };
  },
};

module.exports = pricingService;
