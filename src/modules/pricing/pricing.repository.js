'use strict';

const prisma = require('../../config/database');

const pricingRepository = {
  async listUpdates(filters, { skip, take }, includeDrafts = false) {
    const where = { deleted_at: null };
    if (!includeDrafts) where.is_published = true;
    if (filters.region) {
      where.OR = [
        { region: { equals: filters.region, mode: 'insensitive' } },
        { region: 'GLOBAL' },
      ];
    }
    if (filters.q) {
      const match = { contains: filters.q.replace(/[\\%_]/g, '\\$&'), mode: 'insensitive' };
      where.AND = {
        OR: [{ title: match }, { product_name: match }, { product_code: match }],
      };
    }

    const [total, items] = await prisma.$transaction([
      prisma.pricingUpdate.count({ where }),
      prisma.pricingUpdate.findMany({
        where,
        include: { product: { select: { id: true, pid: true, name: true } } },
        orderBy: [{ effective_date: 'desc' }, { updated_at: 'desc' }],
        skip,
        take,
      }),
    ]);
    return { total, items };
  },

  async findUpdateById(id, includeDrafts = false) {
    const where = { id: String(id), deleted_at: null };
    if (!includeDrafts) where.is_published = true;
    return prisma.pricingUpdate.findFirst({
      where,
      include: { product: { select: { id: true, pid: true, name: true } } },
    });
  },

  async createUpdate(data) {
    return prisma.pricingUpdate.create({
      data,
      include: { product: { select: { id: true, pid: true, name: true } } },
    });
  },

  async updateUpdate(id, data) {
    return prisma.pricingUpdate.update({
      where: { id: String(id) },
      data,
      include: { product: { select: { id: true, pid: true, name: true } } },
    });
  },

  async listSheets(filters, { skip, take }, role = null, includeDrafts = false) {
    const where = { deleted_at: null };
    if (!includeDrafts) {
      where.is_published = true;
      where.media_asset_id = { not: null };
    }
    if (role) {
      where.allowed_roles = { has: role };
    }
    if (filters.region) {
      where.OR = [
        { region: { equals: filters.region, mode: 'insensitive' } },
        { region: 'GLOBAL' },
      ];
    }

    const [total, items] = await prisma.$transaction([
      prisma.priceSheet.count({ where }),
      prisma.priceSheet.findMany({
        where,
        include: {
          media_asset: { select: { id: true, url: true, filename: true, mime_type: true, size_bytes: true } },
        },
        orderBy: [{ effective_date: 'desc' }, { updated_at: 'desc' }],
        skip,
        take,
      }),
    ]);
    return { total, items };
  },

  async findSheetById(id, role = null, includeDrafts = false) {
    const where = { id: String(id), deleted_at: null };
    if (!includeDrafts) where.is_published = true;
    if (role) where.allowed_roles = { has: role };
    return prisma.priceSheet.findFirst({
      where,
      include: {
        media_asset: { select: { id: true, url: true, filename: true, mime_type: true, size_bytes: true } },
      },
    });
  },

  async createSheet(data) {
    return prisma.priceSheet.create({
      data,
      include: {
        media_asset: { select: { id: true, url: true, filename: true, mime_type: true, size_bytes: true } },
      },
    });
  },

  async updateSheet(id, data) {
    return prisma.priceSheet.update({
      where: { id: String(id) },
      data,
      include: {
        media_asset: { select: { id: true, url: true, filename: true, mime_type: true, size_bytes: true } },
      },
    });
  },

  async replaceSheetMedia(sheetId, media) {
    return prisma.$transaction(async (tx) => {
      const asset = await tx.mediaAsset.create({ data: media });
      return tx.priceSheet.update({
        where: { id: String(sheetId) },
        data: { media_asset_id: asset.id },
        include: {
          media_asset: { select: { id: true, url: true, filename: true, mime_type: true, size_bytes: true } },
        },
      });
    });
  },

  async findDistributorDeviceTokens() {
    const businessUsers = await prisma.businessUser.findMany({
      where: { role: 'DISTRIBUTOR', status: 'ACTIVE', organization: { approval_status: 'APPROVED', is_active: true } },
      select: { email: true },
    });
    const emails = businessUsers.map((u) => u.email).filter(Boolean);
    if (!emails.length) return [];

    const users = await prisma.user.findMany({ where: { email: { in: emails }, is_active: true }, select: { id: true } });
    if (!users.length) return [];

    const devices = await prisma.userDevice.findMany({
      where: { user_id: { in: users.map((u) => u.id) }, is_active: true, fcm_token: { not: null } },
      select: { fcm_token: true },
    });
    return devices.map((d) => d.fcm_token).filter(Boolean);
  },
};

module.exports = pricingRepository;
