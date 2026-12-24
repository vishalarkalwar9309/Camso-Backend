'use strict';

const { randomUUID } = require('node:crypto');
const claimsRepository = require('./claims.repository');
const { requireActiveBusinessPartner } = require('../../core/services/businessPartnerAccess');
const auditService = require('../../core/services/auditService');
const fcmService = require('../../core/services/fcmService');
const storage = require('../../core/utils/supabaseStorage');
const mediaRepo = require('../../core/repositories/mediaAsset.repository');
const ApiError = require('../../core/utils/ApiError');
const { parsePagination, buildPaginationMeta } = require('../../core/utils/pagination');

const CLAIM_PORTAL_CONFIG = {
  allow_multiple_photos: true,
  max_photos: 6,
  allowed_photo_extensions: ['jpg', 'jpeg', 'png', 'webp'],
  max_photo_size_bytes: 10 * 1024 * 1024,
  allowed_invoice_extensions: ['pdf', 'jpg', 'jpeg', 'png'],
  max_invoice_size_bytes: 10 * 1024 * 1024,
  required_fields: ['product_name', 'description'],
  allow_replies: true,
};

function formatAttachment(att, isAdmin = false) {
  const file = att.media_asset;
  const downloadPath = isAdmin
    ? `/api/v1/admin/claims/${att.claim_id}/attachments/${att.id}/download`
    : `/api/v1/claims/${att.claim_id}/attachments/${att.id}/download`;

  return {
    id: att.id,
    kind: att.kind,
    file_name: file?.filename || 'Attachment',
    mime_type: file?.mime_type || null,
    file_size_bytes: file?.size_bytes ?? null,
    file_url: downloadPath,
    download_url: downloadPath,
    uploaded_at: att.created_at,
  };
}

function formatMessage(msg, viewerType = 'PARTNER') {
  const isAdminMsg = msg.sender_type === 'ADMIN';
  const isFromUser = viewerType === 'ADMIN' ? isAdminMsg : !isAdminMsg;
  return {
    id: msg.id,
    sender_type: msg.sender_type,
    sender_role: msg.sender_type,
    sender_name: msg.sender_name || (isAdminMsg ? 'CEAT Administrator' : 'Partner User'),
    is_from_user: isFromUser,
    body: msg.body,
    sent_at: msg.created_at,
    created_at: msg.created_at,
  };
}

function formatClaim(claim, { isAdmin = false } = {}) {
  const attachments = Array.isArray(claim.attachments) ? claim.attachments : [];
  const photos = attachments
    .filter((a) => a.kind === 'PHOTO')
    .map((a) => formatAttachment(a, isAdmin));
  const invoices = attachments
    .filter((a) => a.kind === 'INVOICE')
    .map((a) => formatAttachment(a, isAdmin));

  const statusHistory = (claim.status_history || []).map((h) => ({
    id: h.id,
    status: h.status,
    note: h.note,
    updated_by: h.updated_by,
    timestamp: h.created_at,
    created_at: h.created_at,
  }));

  const messages = (claim.messages || []).map((m) =>
    formatMessage(m, isAdmin ? 'ADMIN' : 'PARTNER')
  );

  return {
    id: claim.id,
    claim_reference: claim.claim_number,
    claim_number: claim.claim_number,
    organization_id: claim.organization_id,
    organization: claim.organization || null,
    submitted_by_id: claim.submitted_by_id,
    owner_user_id: claim.submitted_by_id,
    submitted_by: claim.submitted_by || null,
    product_id: claim.product_id,
    product_name: claim.product_name,
    product_code: claim.product_code || claim.product?.pid || null,
    serial_number: claim.serial_number,
    invoice_number: claim.invoice_number,
    description: claim.description,
    status: claim.status,
    status_explanation: claim.status_explanation,
    outcome_summary: claim.resolution_notes,
    resolution_notes: claim.resolution_notes,
    resolved_at: claim.resolved_at,
    submitted_at: claim.created_at,
    created_at: claim.created_at,
    updated_at: claim.updated_at,
    photos,
    invoices,
    status_history: statusHistory,
    messages,
    allow_replies: claim.status !== 'RESOLVED' && claim.status !== 'REJECTED',
  };
}

function generateClaimNumber() {
  const year = new Date().getUTCFullYear();
  const suffix = randomUUID().slice(0, 6).toUpperCase();
  return `CLM-${year}-${suffix}`;
}

const claimsService = {
  async listOrgClaims(businessUser, query) {
    const partner = await requireActiveBusinessPartner(businessUser);
    const { page, pageSize, skip, take } = parsePagination(query);

    const { total, items } = await claimsRepository.listClaims(
      {
        organization_id: partner.organization_id,
        status: query.status,
        q: query.q,
      },
      { skip, take }
    );

    return {
      claims: items.map((c) => formatClaim(c, { isAdmin: false })),
      config: CLAIM_PORTAL_CONFIG,
      pagination: buildPaginationMeta(page, pageSize, total),
    };
  },

  async getOrgClaimById(businessUser, claimId) {
    const partner = await requireActiveBusinessPartner(businessUser);
    const claim = await claimsRepository.findById(claimId);
    if (!claim) {
      throw ApiError.notFound('Claim not found.');
    }
    if (claim.organization_id !== partner.organization_id) {
      throw ApiError.forbidden('You do not have access to this organization claim.');
    }
    return formatClaim(claim, { isAdmin: false });
  },

  async createClaim(businessUser, payload) {
    const partner = await requireActiveBusinessPartner(businessUser);

    let resolvedProductId = null;
    let resolvedProductCode = payload.product_code || null;
    if (payload.product_id) {
      const product = await claimsRepository.findProductByIdOrPid(payload.product_id);
      if (product) {
        resolvedProductId = product.id;
        if (!resolvedProductCode) resolvedProductCode = product.pid;
      }
    }

    const claim = await claimsRepository.createClaim({
      claim_number: generateClaimNumber(),
      organization_id: partner.organization_id,
      submitted_by_id: partner.id,
      submitted_by_label: partner.display_name || partner.email,
      product_id: resolvedProductId,
      product_name: payload.product_name,
      product_code: resolvedProductCode,
      serial_number: payload.serial_number,
      invoice_number: payload.invoice_number,
      description: payload.description,
    });

    return formatClaim(claim, { isAdmin: false });
  },

  async uploadAttachment(businessUser, claimId, file, { kind, file_name }) {
    const partner = await requireActiveBusinessPartner(businessUser);
    const claim = await claimsRepository.findById(claimId);
    if (!claim) {
      throw ApiError.notFound('Claim not found.');
    }
    if (claim.organization_id !== partner.organization_id) {
      throw ApiError.forbidden('You do not have access to upload attachments to this claim.');
    }

    const existingPhotos = (claim.attachments || []).filter((a) => a.kind === 'PHOTO').length;
    const existingInvoices = (claim.attachments || []).filter((a) => a.kind === 'INVOICE').length;
    if (kind === 'PHOTO' && existingPhotos >= CLAIM_PORTAL_CONFIG.max_photos) {
      throw ApiError.badRequest(`Maximum of ${CLAIM_PORTAL_CONFIG.max_photos} photos per claim reached.`);
    }
    if (kind === 'INVOICE' && existingInvoices >= (CLAIM_PORTAL_CONFIG.max_invoices || 6)) {
      throw ApiError.badRequest(`Maximum of ${CLAIM_PORTAL_CONFIG.max_invoices || 6} invoices per claim reached.`);
    }

    const uploadResult = await storage.uploadFileToSupabase({
      file,
      folder: `claims/${claim.id}`,
    });
    if (!mediaRepo.isClaimUrl(uploadResult.url)) {
      throw ApiError.internal('Private claim storage path required.');
    }

    const attachment = await claimsRepository.addAttachment({
      claim_id: claim.id,
      kind,
      uploaded_by_id: partner.id,
      media: {
        url: uploadResult.url,
        filename: (file_name || file.originalname || uploadResult.filename).slice(0, 255),
        mime_type: file.mimetype || uploadResult.mimetype,
        size_bytes: file.size ?? uploadResult.size,
      },
    });

    return formatAttachment(attachment, false);
  },

  async downloadOrgAttachment(businessUser, claimId, attachmentId) {
    const partner = await requireActiveBusinessPartner(businessUser);
    const claim = await claimsRepository.findById(claimId);
    if (!claim) throw ApiError.notFound('Claim not found.');
    if (claim.organization_id !== partner.organization_id) {
      throw ApiError.forbidden('Access denied to this claim attachment.');
    }

    const attachment = await claimsRepository.findAttachment(claim.id, attachmentId);
    if (!attachment || !attachment.media_asset?.url) {
      throw ApiError.notFound('Claim attachment not found.');
    }

    return {
      download_url: await storage.createSignedDownloadUrl(attachment.media_asset.url, 60),
      file_name: attachment.media_asset.filename,
      mime_type: attachment.media_asset.mime_type,
      file_size_bytes: attachment.media_asset.size_bytes,
      expires_in: 60,
    };
  },

  async listOrgMessages(businessUser, claimId) {
    await claimsService.getOrgClaimById(businessUser, claimId);
    const rows = await claimsRepository.listMessages(claimId);
    return rows.map((m) => formatMessage(m, 'PARTNER'));
  },

  async addPartnerMessage(businessUser, claimId, payload) {
    const partner = await requireActiveBusinessPartner(businessUser);
    const claim = await claimsRepository.findById(claimId);
    if (!claim) throw ApiError.notFound('Claim not found.');
    if (claim.organization_id !== partner.organization_id) {
      throw ApiError.forbidden('You do not have access to message on this claim.');
    }
    if (['RESOLVED', 'REJECTED'].includes(claim.status)) {
      throw ApiError.conflict(`Cannot post replies on a ${claim.status.toLowerCase()} claim.`);
    }

    const text = (payload.body || payload.message || '').trim();
    const created = await claimsRepository.addMessage({
      claim_id: claim.id,
      sender_type: partner.role,
      sender_id: partner.id,
      sender_name: partner.display_name || partner.email,
      body: text,
    });

    return formatMessage(created, 'PARTNER');
  },

  // --- Admin Methods ---

  async adminListClaims(query) {
    const { page, pageSize, skip, take } = parsePagination(query);
    const { total, items } = await claimsRepository.listClaims(
      {
        organization_id: query.organization_id,
        status: query.status,
        q: query.q,
      },
      { skip, take }
    );

    return {
      claims: items.map((c) => formatClaim(c, { isAdmin: true })),
      pagination: buildPaginationMeta(page, pageSize, total),
    };
  },

  async adminGetClaimById(claimId) {
    const claim = await claimsRepository.findById(claimId);
    if (!claim) throw ApiError.notFound('Claim not found.');
    return formatClaim(claim, { isAdmin: true });
  },

  async adminUpdateClaimStatus(claimId, payload, admin, auditContext = {}) {
    const existing = await claimsRepository.findById(claimId);
    if (!existing) throw ApiError.notFound('Claim not found.');
    if (['RESOLVED', 'REJECTED'].includes(existing.status)) {
      throw ApiError.conflict(`Cannot post replies on a ${existing.status.toLowerCase()} claim.`);
    }

    const updated = await claimsRepository.updateStatus(claimId, {
      status: payload.status,
      status_explanation: payload.status_explanation,
      resolution_notes: payload.resolution_notes,
      updated_by: admin.email || 'Administrator',
    });

    await auditService.record({
      ...auditContext,
      actor_id: admin.id,
      actor_email: admin.email,
      action: 'STATUS_CHANGE',
      entity_type: 'CLAIM',
      entity_id: claimId,
      before: { status: existing.status, resolution_notes: existing.resolution_notes },
      after: { status: updated.status, resolution_notes: updated.resolution_notes },
    });

    // Notify organization devices asynchronously without blocking status update
    try {
      const tokens = await claimsRepository.findOrgDeviceTokens(existing.organization_id);
      if (tokens.length > 0) {
        await fcmService.sendMulticastNotification({
          tokens,
          title: `Claim ${existing.claim_number} Update`,
          body: `Status changed to ${updated.status}.`,
          data: { type: 'CLAIM_STATUS', claim_id: existing.id, status: updated.status },
        });
      }
    } catch (_) {}

    return formatClaim(updated, { isAdmin: true });
  },

  async adminAddMessage(claimId, payload, admin, auditContext = {}) {
    const existing = await claimsRepository.findById(claimId);
    if (!existing) throw ApiError.notFound('Claim not found.');
    if (['RESOLVED', 'REJECTED'].includes(existing.status)) {
      throw ApiError.conflict(`Cannot post replies on a ${existing.status.toLowerCase()} claim.`);
    }

    const text = (payload.body || payload.message || '').trim();
    const created = await claimsRepository.addMessage({
      claim_id: existing.id,
      sender_type: 'ADMIN',
      sender_id: admin.id,
      sender_name: admin.email || 'CEAT Administrator',
      body: text,
    });

    await auditService.record({
      ...auditContext,
      actor_id: admin.id,
      actor_email: admin.email,
      action: 'UPDATE',
      entity_type: 'CLAIM_MESSAGE',
      entity_id: created.id,
      details: { claim_id: existing.id },
    });

    return formatMessage(created, 'ADMIN');
  },

  async adminDownloadAttachment(claimId, attachmentId) {
    const attachment = await claimsRepository.findAttachment(claimId, attachmentId);
    if (!attachment || !attachment.media_asset?.url) {
      throw ApiError.notFound('Claim attachment not found.');
    }

    return {
      download_url: await storage.createSignedDownloadUrl(attachment.media_asset.url, 60),
      file_name: attachment.media_asset.filename,
      mime_type: attachment.media_asset.mime_type,
      file_size_bytes: attachment.media_asset.size_bytes,
      expires_in: 60,
    };
  },
};

module.exports = claimsService;
