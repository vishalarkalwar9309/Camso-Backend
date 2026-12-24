'use strict';

const { Router } = require('express');
const db = require('../../config/database');
const authGuard = require('../../core/middleware/authGuard');
const trustedAdmin = require('../../core/middleware/trustedAdmin');
const currentRole = require('../../core/services/learnerAccess');
const ApiError = require('../../core/utils/ApiError');
const { sendSuccess } = require('../../core/utils/ApiResponse');
const { upload } = require('../../core/utils/mediaUpload');
const service = require('./training.service');
const cms = require('./training.admin');
const v = require('./training.validation');

const learner = Router();
const admin = Router();
const respond = handler => async (req, res) => sendSuccess(res, await handler(req));

learner.use(authGuard, async (req, res, next) => {
  const role = await currentRole(req);
  if (!role) throw ApiError.forbidden('An approved training account is required.');
  req.learner = { role, key: (req.user.is_business ? 'business:' : 'user:') + req.user.id };
  req.lang = req.query.lang ?? 'en';
  if (typeof req.lang !== 'string' || !/^[a-z]{2}$/.test(req.lang)) throw ApiError.badRequest('Invalid language.');
  res.set('Cache-Control', 'private, no-store');
  next();
});

learner.get('/modules', respond(req => service.list(req.learner, req.lang)));
learner.get('/modules/:id', respond(req => service.detail(req.params.id, req.learner, req.lang)));
learner.get('/modules/:id/quiz', respond(req => service.detail(req.params.id, req.learner, req.lang, true)));
learner.get('/lessons/:id/video', respond(req => service.video(req.params.id, req.learner)));
for (const action of ['complete', 'progress']) {
  learner.post('/lessons/:id/' + action, respond(req =>
    service.progress(req.params.id, req.learner, v.check(v.progress, req.body ?? {}), action === 'complete')));
}
learner.post(['/modules/:id/assess', '/quizzes/:id/submit', '/assessments/:id/submit'], respond(req =>
  service.assess(req.params.id, req.learner, v.check(v.submission, req.body), req.get('Idempotency-Key'))));
learner.get(['/certifications', '/certificates'], respond(req => service.certificates(req.learner)));
learner.get('/certificates/:id/download', async (req, res) => {
  const label = req.user.email || req.user.display_name || req.user.id;
  const { filename, buffer } = await service.certificatePdf(req.params.id, req.learner, label);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  return res.status(200).send(buffer);
});

admin.use(trustedAdmin('SUPER_ADMIN', 'CONTENT_ADMIN'));
admin.get('/modules', respond(() => cms.list()));
admin.get('/modules/:id', respond(req => cms.detail(db, req.params.id)));
admin.post('/modules', async (req, res) =>
  sendSuccess(res, await cms.save(null, v.check(v.moduleData, req.body), req.admin), 201));
admin.put('/modules/:id', respond(req => cms.save(req.params.id, v.check(v.moduleData, req.body), req.admin)));
admin.patch('/modules/:id', respond(req => cms.status(req.params.id, v.check(v.publication, req.body), req.admin)));
admin.delete('/modules/:id', respond(req => cms.status(req.params.id, null, req.admin)));
admin.post('/modules/:id/lessons/:lessonId/video', upload.single('file'), respond(req =>
  cms.uploadVideo(req.params.id, req.params.lessonId, req.file, req.admin)));

module.exports = { learner, admin };
