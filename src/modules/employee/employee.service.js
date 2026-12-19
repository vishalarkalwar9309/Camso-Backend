'use strict';

const prisma = require('../../config/database');
const ApiError = require('../../core/utils/ApiError');
const { createAuditLog } = require('../../core/repositories/auditLog.repository');
const { getManyTranslations, attachManyTranslations } = require('../../core/utils/translate');

const CONTACT_KEY = 'employee_engineering_contacts';

async function requireEmployee(actor, req) {
  // Both callers have verified the access token. Never accept a demo principal.
  if (!actor?.id || actor.role !== 'END_USER' || actor.is_guest ||
      !req?.headers?.authorization?.startsWith('Bearer ') ||
      req.headers.authorization.slice(7).trim().startsWith('demo_mode_')) {
    throw ApiError.forbidden('An approved employee account is required.');
  }
  if (!await hasEntitlement(actor.id)) throw ApiError.forbidden('Employee access is not enabled.');
}

async function hasEntitlement(userId) {
  if (!userId) return false;
  return Boolean(await prisma.employeeEntitlement.findFirst({
    where: { user_id: userId, enabled: true, user: { is_active: true, is_guest: false } },
    select: { user_id: true },
  }));
}

async function setEntitlement(userId, enabled, admin) {
  return prisma.$transaction(async tx => {
    const user = await tx.user.findUnique({ where: { id: userId }, select: { is_active: true, is_guest: true } });
    if (!user) throw ApiError.notFound('Account not found.');
    if (enabled && (!user.is_active || user.is_guest)) {
      throw ApiError.badRequest('Select an active, registered user.');
    }
    const result = await tx.employeeEntitlement.upsert({
      where: { user_id: userId }, update: { enabled }, create: { user_id: userId, enabled },
    });
    await createAuditLog({
      actor_id: admin.id, actor_email: admin.email, action: 'STATUS_CHANGE',
      entity_type: 'EMPLOYEE_ENTITLEMENT', entity_id: userId, details: { enabled },
    }, tx);
    return result;
  });
}

async function portal(lang) {
  const [docs, content] = await Promise.all([
    prisma.document.findMany({
      where: { is_published: true, access_level: 'EMPLOYEE' },
      select: { id: true, document_type: true, files: {
        select: { language_code: true, media_asset: { select: { url: true } } },
      } },
      orderBy: { id: 'asc' },
    }),
    prisma.appContent.findFirst({
      where: { key: CONTACT_KEY, is_active: true }, select: { content: true },
    }),
  ]);
  const translations = docs.length ? await getManyTranslations('DOCUMENT', docs.map(d => d.id)) : [];
  // Only localized titles may override portal output.
  const documents = attachManyTranslations(docs, translations.filter(t => t.field === 'title'), lang)
    .map(({ id, title, document_type, files }) => {
      const available = files.filter(f => privateMedia(f.media_asset?.url));
      const file = available.find(f => f.language_code === lang) || available[0];
      return {
        id, title: title || null, document_type,
        download_url: file ? '/api/v1/documents/' + id + '/download?lang=' + encodeURIComponent(file.language_code) : null,
      };
    });
  const contacts = content?.content?.contacts;
  const engineering_contacts = Array.isArray(contacts) ? contacts
    .filter(c => typeof c?.name === 'string' && c.name.trim())
    .map(c => Object.fromEntries(['name', 'email', 'phone', 'department']
      .filter(key => typeof c[key] === 'string').map(key => [key, c[key]]))) : [];
  return { documents, engineering_contacts };
}

function privateMedia(url) {
  return typeof url === 'string' && (url.startsWith('supabase://') || url.startsWith('documents/'));
}

module.exports = { CONTACT_KEY, requireEmployee, hasEntitlement, setEntitlement, portal, privateMedia };
