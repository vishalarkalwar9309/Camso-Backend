'use strict';

const db = require('../../config/database');
const ApiError = require('../../core/utils/ApiError');
const { getManyTranslations, upsertTranslations, deleteTranslations } = require('../../core/utils/translate');

const orderBy = [{ sort_order: 'asc' }, { id: 'asc' }];
const unavailable = () => ApiError.notFound('Training unavailable.');
const audience = role => ({ deleted_at: null, is_published: true, allowed_roles: { has: role } });

// All editorial and learner writes for the same module serialize, including first submissions.
async function locked(id, operation) {
  return db.$transaction(async tx => {
    const rows = await tx.$queryRaw`SELECT id FROM training_modules WHERE id = ${id} AND deleted_at IS NULL FOR UPDATE`;
    if (!rows.length) throw unavailable();
    return operation(tx);
  }, { timeout: 15000 });
}

function version(row, expected) {
  if (expected !== undefined && row.revision !== expected) throw ApiError.conflict('Reload this module before continuing.');
}

async function read(tx, id, role) {
  const row = await tx.trainingModule.findFirst({
    where: { id, ...(role ? audience(role) : { deleted_at: null }) },
    include: {
      lessons: {
        where: { deleted_at: null, ...(role ? { is_published: true } : {}) }, orderBy,
        include: { video: { select: { url: true, filename: true } },
          document: { select: { is_published: true, access_level: true } } },
      },
      questions: { where: { deleted_at: null }, orderBy },
    },
  });
  if (!row) throw unavailable();
  return row;
}

async function localize(tx, type, rows, lang) {
  if (!rows.length) return;
  const translations = await getManyTranslations(type, rows.map(row => row.id), tx);
  const byId = new Map(rows.map(row => [row.id, row]));
  for (const t of translations) {
    if (lang && t.language_code !== lang) continue;
    const row = byId.get(t.entity_id);
    const value = t.field === 'options' ? JSON.parse(t.value) : t.value;
    if (lang) row[t.field] = value;
    else {
      row.translations ??= {};
      row.translations[t.language_code] ??= {};
      row.translations[t.language_code][t.field] = value;
    }
  }
}

async function translate(tx, module, lang) {
  await localize(tx, 'TRAINING_MODULE', [module], lang);
  await localize(tx, 'TRAINING_LESSON', module.lessons, lang);
  await localize(tx, 'TRAINING_QUESTION', module.questions, lang);
}

async function saveTranslations(tx, type, id, translations) {
  const fields = {};
  for (const [lang, localized] of Object.entries(translations)) {
    for (const [key, value] of Object.entries(localized)) {
      fields[key] ??= {};
      fields[key][lang] = Array.isArray(value) ? JSON.stringify(value) : value;
    }
  }
  await deleteTranslations(type, id, tx);
  await upsertTranslations(type, id, fields, tx);
}

module.exports = { orderBy, unavailable, audience, locked, version, read, localize, translate, saveTranslations };
