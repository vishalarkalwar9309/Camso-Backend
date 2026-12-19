'use strict';

const prisma = require('../../config/database');
const ApiError = require('../../core/utils/ApiError');
const { upsertTranslations } = require('../../core/utils/translate');
const { createAuditLog } = require('../../core/repositories/auditLog.repository');

// attachTranslations merges fields onto records. Never accept structural fields.
const fields = { APP_STRING: ['value'], DOCUMENT: ['title'], FAQ: ['question', 'answer'] };

async function requireLanguage(db, code) {
  if (!await db.language.findUnique({ where: { code }, select: { code: true } })) {
    throw ApiError.badRequest('Language is not registered.');
  }
}

async function list({ language_code, q, page, pageSize }) {
  await requireLanguage(prisma, language_code);
  const where = {
    language_code,
    OR: Object.entries(fields).map(([entity_type, names]) => ({ entity_type, field: { in: names } })),
  };
  if (q) {
    const match = { contains: q.replace(/[\\%_]/g, '\\$&'), mode: 'insensitive' };
    where.AND = { OR: [{ entity_id: match }, { field: match }, { entity_type: match }] };
  }
  const [items, total] = await prisma.$transaction([
    prisma.translation.findMany({
      where, orderBy: [{ entity_type: 'asc' }, { entity_id: 'asc' }, { field: 'asc' }],
      skip: (page - 1) * pageSize, take: pageSize,
    }),
    prisma.translation.count({ where }),
  ]);
  return { items, meta: { total, page, pageSize, totalPages: Math.ceil(total / pageSize) } };
}

async function save(data, admin) {
  const { entity_type, entity_id, language_code, field, value } = data;
  if (!fields[entity_type]?.includes(field)) throw ApiError.badRequest('Unsupported translation field.');
  return prisma.$transaction(async tx => {
    await requireLanguage(tx, language_code);
    const target = { DOCUMENT: tx.document, FAQ: tx.faq }[entity_type];
    if (target && !await target.findUnique({ where: { id: entity_id }, select: { id: true } })) {
      throw ApiError.notFound('Translation target not found.');
    }
    const where = { entity_type_entity_id_field_language_code: { entity_type, entity_id, field, language_code } };
    const before = await tx.translation.findUnique({ where, select: { id: true } });
    await upsertTranslations(entity_type, entity_id, { [field]: { [language_code]: value } }, tx);
    const saved = await tx.translation.findUniqueOrThrow({ where });
    await createAuditLog({
      actor_id: admin.id, actor_email: admin.email, action: before ? 'UPDATE' : 'CREATE',
      entity_type: 'TRANSLATION', entity_id: saved.id,
      details: { entity_type, entity_id, field, language_code },
    }, tx);
    return saved;
  });
}

module.exports = { fields, list, save };
