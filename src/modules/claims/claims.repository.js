'use strict';

const prisma = require('../../config/database');

const CLAIM_DETAIL_INCLUDE = {
  organization: {
    select: { id: true, name: true, code: true, type: true, city: true, country: true },
  },
  submitted_by: {
    select: { id: true, email: true, display_name: true, role: true },
  },
  product: {
    select: { id: true, pid: true, name: true },
  },
  attachments: {
    include: {
      media_asset: {
        select: { id: true, url: true, filename: true, mime_type: true, size_bytes: true },
      },
    },
    orderBy: { created_at: 'asc' },
  },
  status_history: {
    orderBy: { created_at: 'asc' },
  },
  messages: {
    orderBy: { created_at: 'asc' },
  },
};

const claimsRepository = {
  async countAll() {
    return prisma.claim.count();
  },

  async findProductByIdOrPid(productId) {
    if (!productId) return null;
    return prisma.product.findFirst({
      where: { OR: [{ id: productId }, { pid: productId }] },
      select: { id: true, pid: true, name: true },
    });
  },

  async createClaim(data) {
    return prisma.$transaction(async (tx) => {
      const claim = await tx.claim.create({
        data: {
          claim_number: data.claim_number,
          organization_id: data.organization_id,
          submitted_by_id: data.submitted_by_id,
          product_id: data.product_id || null,
          product_name: data.product_name,
          product_code: data.product_code || null,
          serial_number: data.serial_number || null,
          invoice_number: data.invoice_number || null,
          description: data.description,
          status: 'SUBMITTED',
          status_explanation: 'Claim submitted and awaiting review.',
        },
      });

      await tx.claimStatusHistory.create({
        data: {
          claim_id: claim.id,
          status: 'SUBMITTED',
          note: 'Claim registered by partner.',
          updated_by: data.submitted_by_label || 'Partner',
        },
      });

      return tx.claim.findUnique({
        where: { id: claim.id },
        include: CLAIM_DETAIL_INCLUDE,
      });
    });
  },

  async listClaims(filters, { skip, take }) {
    const where = {};
    if (filters.organization_id) where.organization_id = filters.organization_id;
    if (filters.status) where.status = filters.status;
    if (filters.q) {
      const match = { contains: filters.q.replace(/[\\%_]/g, '\\$&'), mode: 'insensitive' };
      where.OR = [
        { claim_number: match },
        { product_name: match },
        { product_code: match },
        { serial_number: match },
        { invoice_number: match },
      ];
    }

    const [total, items] = await prisma.$transaction([
      prisma.claim.count({ where }),
      prisma.claim.findMany({
        where,
        include: CLAIM_DETAIL_INCLUDE,
        orderBy: [{ updated_at: 'desc' }, { id: 'desc' }],
        skip,
        take,
      }),
    ]);
    return { total, items };
  },

  async findById(id) {
    return prisma.claim.findUnique({
      where: { id: String(id) },
      include: CLAIM_DETAIL_INCLUDE,
    });
  },

  async addAttachment({ claim_id, kind, uploaded_by_id, media }) {
    return prisma.$transaction(async (tx) => {
      const asset = await tx.mediaAsset.create({
        data: {
          url: media.url,
          filename: media.filename,
          mime_type: media.mime_type,
          size_bytes: media.size_bytes,
          uploaded_by_admin_id: null,
        },
      });

      return tx.claimAttachment.create({
        data: {
          claim_id,
          media_asset_id: asset.id,
          kind,
          uploaded_by_id: uploaded_by_id || null,
        },
        include: {
          media_asset: {
            select: { id: true, url: true, filename: true, mime_type: true, size_bytes: true },
          },
        },
      });
    });
  },

  async findAttachment(claimId, attachmentId) {
    return prisma.claimAttachment.findFirst({
      where: { id: String(attachmentId), claim_id: String(claimId) },
      include: {
        media_asset: {
          select: { id: true, url: true, filename: true, mime_type: true, size_bytes: true },
        },
      },
    });
  },

  async listMessages(claimId) {
    return prisma.claimMessage.findMany({
      where: { claim_id: String(claimId) },
      orderBy: { created_at: 'asc' },
    });
  },

  async addMessage({ claim_id, sender_type, sender_id, sender_name, body }) {
    return prisma.$transaction(async (tx) => {
      const msg = await tx.claimMessage.create({
        data: {
          claim_id,
          sender_type,
          sender_id,
          sender_name: sender_name || null,
          body,
        },
      });
      await tx.claim.update({
        where: { id: claim_id },
        data: { updated_at: new Date() },
      });
      return msg;
    });
  },

  async updateStatus(claimId, { status, status_explanation, resolution_notes, updated_by }) {
    const isResolved = ['APPROVED', 'REJECTED', 'RESOLVED'].includes(status);
    return prisma.$transaction(async (tx) => {
      await tx.claim.update({
        where: { id: String(claimId) },
        data: {
          status,
          status_explanation: status_explanation !== undefined ? status_explanation : undefined,
          resolution_notes: resolution_notes !== undefined ? resolution_notes : undefined,
          resolved_at: isResolved ? new Date() : null,
        },
      });

      await tx.claimStatusHistory.create({
        data: {
          claim_id: String(claimId),
          status,
          note: status_explanation || resolution_notes || null,
          updated_by: updated_by || 'Administrator',
        },
      });

      return tx.claim.findUnique({
        where: { id: String(claimId) },
        include: CLAIM_DETAIL_INCLUDE,
      });
    });
  },

  async findOrgDeviceTokens(organizationId) {
    const users = await prisma.businessUser.findMany({
      where: { organization_id: organizationId, status: 'ACTIVE' },
      select: { email: true },
    });
    const emails = users.map((u) => u.email).filter(Boolean);
    if (!emails.length) return [];

    const matchedUsers = await prisma.user.findMany({
      where: { email: { in: emails }, is_active: true },
      select: { id: true },
    });
    const userIds = matchedUsers.map((u) => u.id);
    if (!userIds.length) return [];

    const devices = await prisma.userDevice.findMany({
      where: { user_id: { in: userIds }, is_active: true, fcm_token: { not: null } },
      select: { fcm_token: true },
    });
    return devices.map((d) => d.fcm_token).filter(Boolean);
  },
};

module.exports = claimsRepository;
