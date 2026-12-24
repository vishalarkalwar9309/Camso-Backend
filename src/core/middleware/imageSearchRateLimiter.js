'use strict';

/**
 * 1. What this file does:
 *    Provides a dedicated per-IP rate limiter for the unauthenticated
 *    POST /api/v1/search/image OCR/barcode endpoint.
 * 2. Overall design:
 *    Uses express-rate-limit with a tighter burst window than the global API limiter
 *    so one anonymous client cannot monopolize the single recognition worker mutex.
 * 3. Elements in the file:
 *    - imageSearchRateLimiter: Express middleware (10 requests per 60 seconds per IP).
 * 4. Final output of the file:
 *    Exported Express middleware mounted ahead of image.routes.js.
 */

const rateLimit = require('express-rate-limit');

const imageSearchRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === 'test' && process.env.ENABLE_IMAGE_RATE_LIMIT_TEST !== 'true',
  message: {
    success: false,
    error: {
      type: 'RATE_LIMIT_EXCEEDED',
      message: 'Too many image search requests. Please wait a minute or search manually.',
      details: [],
    },
    manual_search: true,
  },
});

module.exports = imageSearchRateLimiter;
