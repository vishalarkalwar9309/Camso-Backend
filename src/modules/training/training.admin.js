'use strict';

const { randomUUID } = require('node:crypto');
const db = require('../../config/database');
const ApiError = require('../../core/utils/ApiError');
const { createAuditLog } = require('../../core/repositories/auditLog.repository');
const media = require('../../core/repositories/mediaAsset.repository');
const storage = require('../../core/utils/supabaseStorage');
const repo = require('./training.repository');

async function audit(tx, actor, row, action, lessonId) {
  await createAuditLog({
    actor_id: actor.id, actor_email: actor.email, action,
    entity_type: 'TRAINING_MODULE', entity_id: row.id,
    details: { revision: row.revision, is_published: row.is_published, lesson_id: lessonId || null },
  }, tx);
}

async function detail(tx, id) {
  const row = await repo.read(tx, id);
  await repo.translate(tx, row);
  row.lessons = row.lessons.map(({ video, document, video_media_asset_id, ...lesson }) =>
    ({ ...lesson, video_filename: video?.filename || null }));
  return row;
}

async function list() {
  return db.trainingModule.findMany({
    where: { deleted_at: null }, orderBy: repo.orderBy,
    select: { id: true, title: true, revision: true, is_published: true, sort_order: true,
      _count: { select: { submissions: true, certifications: true } } },
  });
}

async function replaceRows(tx, model, type, moduleId, rows) {
  const keep = [];
  for (const { id, translations, ...data } of rows) {
    if (id && keep.includes(id)) throw ApiError.badRequest('Duplicate training item.');
    if (id) {
      const update = await model.updateMany({ where: { id, module_id: moduleId, deleted_at: null }, data });
      if (!update.count) throw repo.unavailable();
    }
    const key = id || (await model.create({ data: { ...data, module_id: moduleId } })).id;
    keep.push(key);
    await repo.saveTranslations(tx, type, key, translations);
  }
  await model.updateMany({
    where: { module_id: moduleId, deleted_at: null, id: { notIn: keep } }, data: { deleted_at: new Date() },
  });
}

async function save(id, body, actor) {
  const { lessons, questions, translations, revision, ...data } = body;
  if (id && !revision) throw ApiError.badRequest('Revision required.');
  for (const q of questions) {
    // With every option correct, a two-option MULTIPLE_CHOICE reveals the answer.
    if (q.options.length === 2 && q.correct_indices.length === 2) {
      throw ApiError.badRequest('A two-option question requires one correct answer.');
    }
    if (q.correct_indices.some(i => i >= q.options.length) ||
        Object.values(q.translations).some(t => t.options && t.options.length !== q.options.length)) {
      throw ApiError.badRequest('Answer or translation does not match the options.');
    }
  }
  const write = async tx => {
    const codes = new Set([body, ...lessons, ...questions].flatMap(item => Object.keys(item.translations)));
    if (codes.size && await tx.language.count({ where: { code: { in: [...codes] } } }) !== codes.size) {
      throw ApiError.badRequest('Unregistered language.');
    }
    for (const lesson of lessons) {
      if (lesson.document_id && !await tx.document.findFirst({
        where: { id: lesson.document_id, is_published: true, access_level: 'PUBLIC' },
      })) throw ApiError.badRequest('Only published public reference documents can be linked.');
    }
    if (id) repo.version(await tx.trainingModule.findUnique({ where: { id } }), revision);
    const row = id
      ? await tx.trainingModule.update({ where: { id }, data: { ...data, is_published: false, revision: { increment: 1 } } })
      : await tx.trainingModule.create({ data });
    await repo.saveTranslations(tx, 'TRAINING_MODULE', row.id, translations);
    await replaceRows(tx, tx.trainingLesson, 'TRAINING_LESSON', row.id, lessons);
    await replaceRows(tx, tx.trainingQuizQuestion, 'TRAINING_QUESTION', row.id, questions);
    await audit(tx, actor, row, id ? 'UPDATE' : 'CREATE');
    return detail(tx, row.id);
  };
  return id ? repo.locked(id, write) : db.$transaction(write, { timeout: 15000 });
}

function publishable(row) {
  const lessons = row.lessons.filter(l => l.is_published);
  if (!row.allowed_roles.length || !lessons.length || lessons.some(l =>
    !l.content && !media.isTrainingUrl(l.video?.url))) {
    throw ApiError.badRequest('Select an audience and provide text or a private video for every published lesson.');
  }
  if (row.questions.length && (row.passing_percent == null || row.allow_retry == null)) {
    throw ApiError.badRequest('Configure a passing percentage and retry policy.');
  }
  if (row.certification_enabled && (!row.certificate_title || !row.questions.length ||
      !lessons.some(l => l.is_required) || row.lessons.some(l => l.is_required && !l.is_published))) {
    throw ApiError.badRequest('Certificates require a title, questions and published required lessons.');
  }
}

async function status(id, body, actor) {
  return repo.locked(id, async tx => {
    const row = await repo.read(tx, id);
    repo.version(row, body?.revision);
    if (body?.is_published) publishable(row);
    const updated = await tx.trainingModule.update({
      where: { id }, data: body ? { is_published: body.is_published } : { deleted_at: new Date(), is_published: false },
    });
    await audit(tx, actor, updated, !body ? 'DELETE' : body.is_published ? 'PUBLISH' : 'UNPUBLISH');
    return { id, is_published: updated.is_published };
  });
}

async function uploadVideo(id, lessonId, file, actor) {
  if (!file || !['video/mp4', 'video/quicktime'].includes(file.mimetype) ||
      file.buffer.subarray(4, 8).toString() !== 'ftyp') throw ApiError.badRequest('Expected an MP4 or MOV file.');
  const lesson = await db.trainingLesson.findFirst({
    where: { id: lessonId, module_id: id, deleted_at: null, module: { deleted_at: null } },
    select: { module: { select: { revision: true } } },
  });
  if (!lesson) throw repo.unavailable();
  const stored = await storage.uploadFileToSupabase({ file, folder: 'training-videos/' + randomUUID() });
  if (!media.isTrainingUrl(stored.url)) throw ApiError.internal('Private storage required.');
  return repo.locked(id, async tx => {
    const row = await repo.read(tx, id);
    repo.version(row, lesson.module.revision);
    const video = await media.createMediaAsset({ url: stored.url, filename: file.originalname.slice(0, 255),
      mime_type: file.mimetype, size_bytes: file.size, uploaded_by_admin_id: actor.id }, tx);
    await tx.trainingLesson.update({ where: { id: lessonId }, data: { video_media_asset_id: video.id } });
    const updated = await tx.trainingModule.update({ where: { id }, data: { revision: { increment: 1 }, is_published: false } });
    await audit(tx, actor, updated, 'UPDATE', lessonId);
    return detail(tx, id);
  });
}

module.exports = { detail, list, save, status, uploadVideo };
