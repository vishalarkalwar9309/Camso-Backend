'use strict';

const multer = require('multer');
const { sendSuccess } = require('../../core/utils/ApiResponse');
const recognition = require('./image.recognition');
const search = require('./image.search');

const max = 5 * 1024 * 1024;
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { files: 1, fields: 0, parts: 2, fileSize: max + 1, fieldNameSize: 40 },
}).single('file');

function accepts({ buffer, mimetype }) {
  const head = buffer.subarray(0, 12).toString('hex');
  let type;
  if (head.startsWith('ffd8ff')) type = 'image/jpeg';
  if (head.startsWith('89504e470d0a1a0a')) type = 'image/png';
  if (/^52494646.{8}57454250$/.test(head)) type = 'image/webp';
  // Flutter's byte multipart helper can use application/octet-stream.
  return type && [type, 'application/octet-stream'].includes(mimetype);
}

function fallback(res, status, code, message) {
  return res.status(status).json({ success: false, error: { type: code, message }, manual_search: true });
}

let busy = false;
module.exports = async function imageSearch(req, res, next) {
  res.set('Cache-Control', 'no-store');
  if (busy) return fallback(res, 429, 'BUSY', 'Try again shortly or search manually.');
  if (!req.is('multipart/form-data')) return fallback(res, 415, 'INVALID_FORMAT', 'Send a multipart file.');
  if (Number(req.headers['content-length']) > max + 16384) {
    return fallback(res, 413, 'FILE_TOO_LARGE', 'Maximum file size is 5 MB.');
  }
  busy = true;
  let timer;
  try {
    const error = await new Promise(resolve => {
      timer = setTimeout(() => { req.destroy(); resolve(new Error('Upload timeout')); }, 15000);
      upload(req, res, resolve);
    });
    clearTimeout(timer);
    if (req.destroyed && !req.complete) return;
    if (error?.code === 'LIMIT_FILE_SIZE' || req.file?.size > max) {
      return fallback(res, 413, 'FILE_TOO_LARGE', 'Maximum file size is 5 MB.');
    }
    if (error || !req.file?.size) return fallback(res, 400, 'INVALID_UPLOAD', 'Attach one image in file.');
    if (!accepts(req.file)) return fallback(res, 415, 'INVALID_FORMAT', 'Use JPEG, PNG or WebP.');
    let output;
    try {
      output = await recognition.recognize(req.file.buffer);
    } catch (err) {
      const timeout = err.code === 'TIMEOUT';
      return fallback(res, timeout ? 504 : 503, timeout ? 'TIMEOUT' : 'UNAVAILABLE',
        'Image recognition unavailable. Search by product code or size.');
    }
    if (output.invalid) return fallback(res, 422, 'INVALID_IMAGE', 'Unreadable or oversized image. Try a smaller photo.');
    return sendSuccess(res, await search.match(output));
  } catch (err) {
    return next(err);
  } finally {
    clearTimeout(timer);
    delete req.file;
    busy = false;
  }
};
