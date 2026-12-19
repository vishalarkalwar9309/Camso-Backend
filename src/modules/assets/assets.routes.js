'use strict';

const { Router } = require('express');
const authGuard = require('../../core/middleware/authGuard');
const trustedAdmin = require('../../core/middleware/trustedAdmin');
const { upload } = require('../../core/utils/mediaUpload');
const { sendSuccess } = require('../../core/utils/ApiResponse');
const service = require('./assets.service');
const v = require('./assets.validation');

const library = Router();
const admin = Router();
const editors = trustedAdmin('SUPER_ADMIN', 'CONTENT_ADMIN', 'MARKETING');

function noStore(req, res, next) {
  res.set('Cache-Control', 'private, no-store');
  next();
}

function listing(scope) {
  return async (req, res) => {
    const filters = v.validate(v.list, req.query);
    const where = scope === 'admin' ? {} : await service.visible(req, scope === 'logos');
    const { items, meta } = await service.list(where, filters, scope === 'admin');
    return sendSuccess(res, items, 200, meta);
  };
}

library.use(noStore);
library.get('/logos', listing('logos'));
library.use((req, res, next) => req.headers.authorization ? authGuard(req, res, next) : next());
library.get('/', listing('library'));
library.get('/:id/download', async (req, res) => {
  return sendSuccess(res, await service.download(req.params.id, await service.visible(req)));
});

// Mounted after adminGuard. Preview is an editorial action, including for drafts.
admin.use(noStore, editors);
admin.get('/', listing('admin'));
admin.get('/:id', async (req, res) => sendSuccess(res, await service.detail(req.params.id)));
admin.get('/:id/preview', async (req, res) => sendSuccess(res, await service.download(req.params.id, {})));
admin.post('/', async (req, res) => sendSuccess(res,
  await service.create(v.validate(v.create, req.body), req.admin), 201));
admin.patch('/:id', async (req, res) => {
  const publishing = req.body?.is_published !== undefined;
  const data = v.validate(publishing ? v.publication : v.edit, req.body);
  const action = publishing ? (data.is_published ? 'PUBLISH' : 'UNPUBLISH') : 'UPDATE';
  return sendSuccess(res, await service.change(req.params.id, data, action, req.admin));
});
admin.post('/:id/upload', upload.single('file'), async (req, res) => {
  v.validateFile(req.file);
  return sendSuccess(res, await service.replaceFile(req.params.id, req.file, req.admin));
});
admin.delete('/:id', async (req, res) => sendSuccess(res,
  await service.change(req.params.id, { deleted_at: new Date() }, 'DELETE', req.admin)));

module.exports = { library, admin };
