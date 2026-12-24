'use strict';

/**
 * 1. What this file does:
 *    Validates uploaded file buffers by inspecting magic-byte headers rather than
 *    trusting client-declared MIME types alone.
 * 2. Overall design:
 *    Pure synchronous helper with zero external dependencies supporting PDF, JPEG, PNG,
 *    WebP, and ISO BMFF video containers (MP4/MOV).
 * 3. Elements in the file:
 *    - detectMimeFromBuffer(buffer): returns canonical MIME string or null.
 *    - assertMatchingFileSignature(buffer, declaredMime): throws ApiError(400) if unrecognized/mismatched.
 * 4. Final output of the file:
 *    Exported helper functions consumed by mediaUpload.js and security unit tests.
 */

const ApiError = require('./ApiError');

/**
 * Detects canonical MIME type from leading magic bytes.
 *
 * @param {Buffer} buffer
 * @returns {string|null}
 */
function detectMimeFromBuffer(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 4) return null;

  const hex4 = buffer.subarray(0, 4).toString('hex');
  // %PDF (25 50 44 46)
  if (hex4 === '25504446') return 'application/pdf';
  // JPEG (FF D8 FF)
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg';
  // PNG (89 50 4E 47 0D 0A 1A 0A)
  if (buffer.length >= 8 && buffer.subarray(0, 8).toString('hex') === '89504e470d0a1a0a') return 'image/png';
  // WebP (RIFF....WEBP)
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  // MP4 / QuickTime MOV (....ftyp)
  if (buffer.length >= 12 && buffer.subarray(4, 8).toString('ascii') === 'ftyp') {
    const brand = buffer.subarray(8, 12).toString('ascii');
    return brand === 'qt  ' ? 'video/quicktime' : 'video/mp4';
  }

  return null;
}

/**
 * Asserts the buffer header matches an allowed MIME type and is consistent with declaredMime.
 *
 * @param {Buffer} buffer
 * @param {string} declaredMime
 * @returns {string} Verified canonical MIME type
 */
function assertMatchingFileSignature(buffer, declaredMime) {
  const detected = detectMimeFromBuffer(buffer);
  if (!detected) {
    throw ApiError.badRequest('Uploaded file signature is unrecognized or unsupported.');
  }

  const normalizedDeclared = String(declaredMime || '').toLowerCase().trim();
  const normalized = normalizedDeclared === 'image/jpg' ? 'image/jpeg' : normalizedDeclared;
  const videoPair =
    (detected === 'video/mp4' || detected === 'video/quicktime') &&
    (normalized === 'video/mp4' || normalized === 'video/quicktime');

  if (normalized && normalized !== 'application/octet-stream' && detected !== normalized && !videoPair) {
    throw ApiError.badRequest(
      `File content (${detected}) does not match declared MIME type (${normalizedDeclared}).`,
    );
  }

  return detected;
}

module.exports = {
  detectMimeFromBuffer,
  assertMatchingFileSignature,
};
