'use strict';

const { createHash } = require('node:crypto');
const db = require('../../config/database');
const ApiError = require('../../core/utils/ApiError');
const media = require('../../core/repositories/mediaAsset.repository');
const storage = require('../../core/utils/supabaseStorage');
const repo = require('./training.repository');

function counts(lessons, progress) {
  const done = progress.filter(p => p.completed_at).length;
  return {
    completed_lessons_count: done, total_lessons_count: lessons.length,
    progress_percent: lessons.length ? Math.floor(done * 100 / lessons.length) : 0,
    status: done && done === lessons.length ? 'COMPLETED' : progress.length ? 'IN_PROGRESS' : 'NOT_STARTED',
  };
}

function summary(row, records) {
  return { id: row.id, revision: row.revision, title: row.title, description: row.description,
    sort_order: row.sort_order, updated_at: row.updated_at, ...counts(row.lessons, records) };
}

async function list({ role, key }, lang) {
  const rows = await db.trainingModule.findMany({
    where: repo.audience(role), orderBy: repo.orderBy,
    include: { lessons: { where: { is_published: true, deleted_at: null },
      select: { progress: { where: { learner_key: key }, select: { revision: true, completed_at: true } } } } },
  });
  await repo.localize(db, 'TRAINING_MODULE', rows, lang);
  return rows.map(row => summary(row, row.lessons.flatMap(l => l.progress.filter(p => p.revision === row.revision))));
}

function records(tx, row, key) {
  return tx.trainingProgress.findMany({ where: {
    learner_key: key, revision: row.revision, lesson_id: { in: row.lessons.map(l => l.id) },
  } });
}

function result(attempt) {
  return { submission_id: attempt.id, score: attempt.score, max_score: attempt.max_score,
    passed: attempt.passed, status: attempt.passed ? 'PASSED' : 'FAILED', submitted_at: attempt.submitted_at };
}

async function quiz(row, key) {
  if (!row.questions.length) return null;
  const last = await db.trainingSubmission.findFirst({
    where: { learner_key: key, module_id: row.id, revision: row.revision }, orderBy: { submitted_at: 'desc' },
  });
  return {
    id: row.id, title: row.title, revision: row.revision, passing_percent: row.passing_percent,
    allow_retry: row.allow_retry, allow_unanswered: false, last_submission: last ? result(last) : null,
    questions: row.questions.map(q => ({
      id: q.id, prompt: q.prompt, is_required: true,
      question_type: q.correct_indices.length > 1 ? 'MULTIPLE_CHOICE' : 'SINGLE_CHOICE',
      options: q.options.map((label, i) => ({ id: String(i), label })),
    })),
  };
}

async function videoUrl(file) {
  if (!media.isTrainingUrl(file?.url)) throw repo.unavailable();
  return storage.createSignedDownloadUrl(file.url, 60);
}

async function detail(id, { role, key }, lang, quizOnly = false) {
  const row = await repo.read(db, id, role);
  await repo.translate(db, row, lang);
  const assessment = await quiz(row, key);
  if (quizOnly) {
    if (!assessment) throw repo.unavailable();
    return assessment;
  }
  const progress = await records(db, row, key);
  const lessons = await Promise.all(row.lessons.map(async lesson => {
    const state = progress.find(p => p.lesson_id === lesson.id);
    const reference = lesson.document;
    const video = lesson.video;
    return {
      id: lesson.id, module_id: id, title: lesson.title, content: lesson.content,
      sort_order: lesson.sort_order, is_required: lesson.is_required,
      is_completed: Boolean(state?.completed_at), resume_position_seconds: state?.position_seconds || 0,
      lesson_type: video ? 'VIDEO' : 'TEXT',
      video_url: video ? await videoUrl(video).catch(() => null) : null,
      document_id: reference?.is_published && reference.access_level === 'PUBLIC' ? lesson.document_id : null,
    };
  }));
  return { ...summary(row, progress), lessons, quiz: assessment, assessment };
}

async function lessonFor(id, role) {
  const lesson = await db.trainingLesson.findFirst({
    where: { id, deleted_at: null, is_published: true, module: repo.audience(role) },
    select: { module_id: true, video: { select: { url: true } } },
  });
  if (!lesson) throw repo.unavailable();
  return lesson;
}

async function video(id, { role }) {
  return { video_url: await videoUrl((await lessonFor(id, role)).video), expires_in: 60 };
}

async function progress(id, { role, key }, body, complete) {
  const { module_id } = await lessonFor(id, role);
  if (body.module_id && body.module_id !== module_id) throw repo.unavailable();
  return repo.locked(module_id, async tx => {
    const row = await repo.read(tx, module_id, role);
    repo.version(row, body.revision);
    const lesson = row.lessons.find(l => l.id === id);
    if (!lesson) throw repo.unavailable();
    if (!complete && (!lesson.video || body.position_seconds === undefined)) {
      throw ApiError.badRequest('Video position required.');
    }
    const identity = { lesson_id: id, learner_key: key, revision: row.revision };
    const where = { lesson_id_learner_key_revision: identity };
    const prior = await tx.trainingProgress.findUnique({ where });
    const data = { position_seconds: body.position_seconds ?? prior?.position_seconds ?? 0 };
    if (complete && !prior?.completed_at) data.completed_at = new Date();
    const saved = await tx.trainingProgress.upsert({ where, update: data, create: { ...identity, ...data } });
    const current = counts(row.lessons, await records(tx, row, key));
    return { ...current, module_status: current.status, is_completed: Boolean(saved.completed_at) };
  });
}

function grade(questions, answers) {
  if (Object.keys(answers).length !== questions.length) throw ApiError.badRequest('Answer every question exactly once.');
  let score = 0;
  const normalized = {};
  for (const q of questions) {
    const input = answers[q.id];
    const values = Array.isArray(input) ? input : [input];
    if ((!Array.isArray(input) && q.correct_indices.length > 1) ||
        (q.correct_indices.length === 1 && values.length !== 1) ||
        values.some(v => !/^(0|[1-9][0-9]*)$/.test(v) || Number(v) >= q.options.length)) {
      throw ApiError.badRequest('Invalid question or option.');
    }
    const indices = values.map(Number).sort((a, b) => a - b);
    normalized[q.id] = indices;
    if (indices.length === q.correct_indices.length && indices.every(i => q.correct_indices.includes(i))) score++;
  }
  return { score, normalized };
}

async function assess(id, { key, role }, body, requestId) {
  if (requestId !== undefined && !/^[\w.:-]{1,100}$/.test(requestId)) throw ApiError.badRequest('Invalid idempotency key.');
  return repo.locked(id, async tx => {
    const row = await repo.read(tx, id, role);
    repo.version(row, body.revision);
    if (!row.questions.length || row.passing_percent == null || row.allow_retry == null) throw repo.unavailable();
    const { score, normalized } = grade(row.questions, body.answers);
    const encoded = JSON.stringify(normalized);
    const request_key = requestId ? 'id:' + requestId : 'answers:' + createHash('sha256').update(encoded).digest('hex');
    const identity = { learner_key: key, module_id: id };
    const scope = { ...identity, revision: row.revision };
    const existing = await tx.trainingSubmission.findFirst({ where: { ...scope, request_key } });
    if (existing) {
      if (Object.keys(normalized).some(k => JSON.stringify(existing.answers[k]) !== JSON.stringify(normalized[k]))) {
        throw ApiError.conflict('Idempotency key already used for another submission.');
      }
      return result(existing);
    }
    const completed = new Set((await records(tx, row, key)).filter(p => p.completed_at).map(p => p.lesson_id));
    if (row.lessons.some(l => l.is_required && !completed.has(l.id))) {
      throw ApiError.conflict('Complete all required lessons before assessment.');
    }
    if (!row.allow_retry && await tx.trainingSubmission.count({ where: scope })) {
      throw ApiError.conflict('Retries are disabled.');
    }
    const max_score = row.questions.length;
    const passed = score * 100 >= row.passing_percent * max_score;
    const attempt = await tx.trainingSubmission.create({
      data: { ...scope, request_key, answers: normalized, score, max_score, passed },
    });
    if (passed && row.certification_enabled) {
      await tx.trainingCertification.upsert({
        where: { module_id_learner_key: identity }, update: {},
        create: { ...identity, submission_id: attempt.id, title: row.certificate_title },
      });
    }
    return result(attempt);
  });
}

async function certificates({ key, role }) {
  const rows = await db.trainingCertification.findMany({
    where: { learner_key: key, module: repo.audience(role) },
    select: { id: true, title: true, module_id: true, module: { select: { title: true } }, issued_at: true },
    orderBy: { issued_at: 'desc' },
  });
  return rows.map(({ module, ...item }) => ({ ...item, module_title: module.title, status: 'Issued' }));
}

async function certificatePdf(certId, { key, role }, learnerLabel) {
  const row = await db.trainingCertification.findFirst({
    where: { id: String(certId), learner_key: key, module: repo.audience(role) },
    select: { id: true, title: true, module_id: true, module: { select: { title: true } }, issued_at: true },
  });
  if (!row) throw ApiError.notFound('Certificate not found.');
  const { buildCertificatePdf } = require('./certificatePdf');
  const buffer = buildCertificatePdf({
    id: row.id,
    title: row.title,
    module_title: row.module.title,
    learner_label: learnerLabel,
    issued_at: row.issued_at,
    status: 'Issued',
  });
  return { filename: `camso-certificate-${row.id}.pdf`, buffer };
}

module.exports = { list, detail, progress, video, assess, certificates, certificatePdf };
