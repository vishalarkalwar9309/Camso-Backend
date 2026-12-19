'use strict';

const { randomUUID } = require('node:crypto');
const db = require('../../config/database');
const ApiError = require('../../core/utils/ApiError');
const { parsePagination, buildMeta } = require('../../core/utils/pagination');
const storage = require('../../core/utils/supabaseStorage');
const media = require('../../core/repositories/mediaAsset.repository');
const { createAuditLog } = require('../../core/repositories/auditLog.repository');
const { hasEntitlement } = require('../employee/employee.service');
const { checkVisibility } = require('./assets.validation');

const include = { media_asset: { select: { filename: true, mime_type: true, size_bytes: true, url: true } } };
const publicLogo = { asset_type: 'LOGO', is_public: true };
const missing = () => ApiError.notFound('Asset unavailable.');

// Client claims select the kind of account to check, never the audience on their own.
async function currentRole(req) {
  const user = req.user;
  if (!user?.id || user.is_guest || req.headers.authorization?.startsWith('Bearer demo_mode_')) return null;
  if (user.is_business && user.org_id) {
    const partner = await db.businessUser.findFirst({
      where: {
        id: user.id, role: user.role, status: 'ACTIVE', organization_id: user.org_id,
        organization: { type: user.role, is_active: true, approval_status: 'APPROVED' },
      },
      select: { role: true },
    });
    return partner?.role;
  }
  if (user.role === 'END_USER' && await hasEntitlement(user.id)) return 'EMPLOYEE';
  return null;
}

async function visible(req, logosOnly = false) {
  const role = logosOnly ? null : await currentRole(req);
  const OR = [publicLogo];
  if (role) OR.push({ is_public: false, allowed_roles: { has: role } });
  return { is_published: true, media_asset_id: { not: null }, OR };
}

function metadata(row, admin = false) {
  const { id, title, description, asset_type, is_public, updated_at, media_asset: file } = row;
  const data = {
    id, title, description, asset_type, category: asset_type, is_public, updated_at,
    file_name: file?.filename ?? null, file_size_bytes: file?.size_bytes ?? null,
    mime_type: file?.mime_type ?? null, format: file?.mime_type.split('/')[1].toUpperCase() ?? null,
  };
  return admin
    ? { ...data, allowed_roles: row.allowed_roles, is_published: row.is_published }
    : { ...data, is_authorized: true, download_url: '/api/v1/assets/' + id + '/download' };
}

async function list(scope, filters, admin) {
  const { page, pageSize, skip, take } = parsePagination(filters);
  const where = { ...scope, deleted_at: null };
  if (filters.category) where.asset_type = filters.category;
  if (filters.q) {
    const match = { contains: filters.q.replace(/[\\%_]/g, '\\$&'), mode: 'insensitive' };
    where.AND = { OR: [{ title: match }, { description: match }] };
  }
  const [records, total] = await db.$transaction([
    db.marketingAsset.findMany({ where, include, skip, take, orderBy: [{ updated_at: 'desc' }, { id: 'asc' }] }),
    db.marketingAsset.count({ where }),
  ]);
  return { items: records.map(row => metadata(row, admin)), meta: buildMeta(page, pageSize, total) };
}

async function find(id, scope = {}) {
  const row = await db.marketingAsset.findFirst({ where: { id, deleted_at: null, ...scope }, include });
  if (!row) throw missing();
  return row;
}

async function detail(id) {
  return metadata(await find(id), true);
}

async function download(id, scope) {
  const { media_asset: file } = await find(id, scope);
  if (!file || !media.isLibraryUrl(file.url)) throw missing();
  return {
    download_url: await storage.createSignedDownloadUrl(file.url, 60),
    file_name: file.filename, mime_type: file.mime_type, file_size_bytes: file.size_bytes, expires_in: 60,
  };
}

async function audited(tx, row, action, admin, changed) {
  await createAuditLog({
    actor_id: admin.id, actor_email: admin.email, action, entity_type: 'MARKETING_ASSET', entity_id: row.id,
    details: { changed, asset_type: row.asset_type, is_public: row.is_public,
      is_published: row.is_published, allowed_roles: row.allowed_roles },
  }, tx);
  return metadata(row, true);
}

async function create(data, admin) {
  checkVisibility(data);
  return db.$transaction(async tx => {
    const row = await tx.marketingAsset.create({ data, include });
    return audited(tx, row, 'CREATE', admin, Object.keys(data));
  });
}

// Metadata edits and file replacements always return to draft for explicit approval.
async function change(id, data, action, admin, replacement = null) {
  const previous = replacement?.previous || await find(id);
  const changes = { is_published: false, ...data };
  checkVisibility({ ...previous, ...changes });
  if (changes.is_published && !media.isLibraryUrl(previous.media_asset?.url)) throw missing();
  return db.$transaction(async tx => {
    if (replacement) {
      const file = await media.createMediaAsset(replacement.file, tx);
      changes.media_asset_id = file.id;
    }
    const { count } = await tx.marketingAsset.updateMany({
      where: { id, updated_at: previous.updated_at, deleted_at: null }, data: changes,
    });
    if (!count) throw ApiError.conflict('This asset changed. Reload before retrying.');
    const row = await tx.marketingAsset.findUniqueOrThrow({ where: { id }, include });
    return audited(tx, row, action, admin, Object.keys(changes));
  });
}

async function replaceFile(id, file, admin) {
  const previous = await find(id);
  const result = await storage.uploadFileToSupabase({ file, folder: 'marketing-assets/' + randomUUID() });
  if (!media.isLibraryUrl(result.url)) throw ApiError.internal('Private storage required.');
  return change(id, {}, 'UPDATE', admin, {
    previous,
    file: { url: result.url, filename: file.originalname.slice(0, 255), mime_type: file.mimetype,
      size_bytes: file.size, uploaded_by_admin_id: admin.id },
  });
}

module.exports = { visible, list, detail, download, create, change, replaceFile };
