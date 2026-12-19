'use strict';

/**
 * search.service — Business logic for product search, ranking, and search aggregation.
 */

const repo = require('./search.repository');
const ApiError = require('../../core/utils/ApiError');

/**
 * Extract spec_* query parameters (e.g. spec_width=300mm -> { key: 'width', value: '300mm' }).
 *
 * @param {object} query
 * @returns {Array<{ key: string, value: string }>}
 */
function extractSpecFilters(query) {
  const specFilters = [];

  Object.keys(query).forEach((paramKey) => {
    if (paramKey.startsWith('spec_') && paramKey.length > 5) {
      const rawKey = paramKey.slice(5).trim();
      const val = query[paramKey];
      if (val !== undefined && val !== null && val !== '') {
        specFilters.push({
          key: rawKey.replace(/_/g, ' '),
          value: String(val).trim(),
        });
      }
    }
  });

  for (const key of ['vehicle_model', 'equipment_model', 'application_type', 'industry_segment']) {
    if (query[key]) {
      specFilters.push({ key: key.replace('_', ' '), value: query[key], exact: true });
    }
  }
  return specFilters;
}

/**
 * Normalize search query string.
 *
 * @param {string} raw
 * @returns {string}
 */
function normalizeQuery(raw) {
  if (!raw || typeof raw !== 'string') return '';
  return raw.trim().replace(/\s+/g, ' ');
}

/**
 * Execute product search with 6-tier ranking, query logging, and popular aggregation.
 *
 * @param {object} queryParams
 * @param {{ userId?: string | null, deviceId?: string | null }} [authContext]
 * @returns {Promise<{ items: object[], total: number, query: string }>}
 */
async function search(queryParams, authContext = {}) {
  const { q, category, page = 1, pageSize = 20 } = queryParams;
  const countryCode = queryParams.country || queryParams.region || 'GLOBAL';
  const normalizedQ = normalizeQuery(q);
  const specFilters = extractSpecFilters(queryParams);

  const { items, total } = await repo.searchRankedProducts({
    query: normalizedQ,
    categoryId: category || null,
    specFilters,
    page: Number(page),
    pageSize: Number(pageSize),
  });

  // If a search query was executed, record in search_logs and popular_searches
  if (normalizedQ) {
    const filtersMeta = {
      category: category || null,
      specFilters: specFilters.length > 0 ? specFilters : null,
    };

    // Finish recording before the caller can clear history on the next request.
    const writes = await Promise.allSettled([
      repo.logSearch({
        countryCode,
        isBusiness: Boolean(authContext.isBusiness),
        userId: authContext.userId || null,
        deviceId: authContext.deviceId || null,
        queryText: normalizedQ,
        filters: filtersMeta,
        resultsCount: total,
      }),
      repo.incrementPopularSearch(normalizedQ, countryCode),
    ]);
    if (writes.some(result => result.status === 'rejected')) {
      console.error('[SEARCH] Could not persist all search metrics');
    }

    try {
      const prisma = require('../../config/database');
      if (process.env.NODE_ENV !== 'test' && prisma && prisma.userActivity && typeof prisma.userActivity.create === 'function') {
        prisma.userActivity.create({
          data: {
            user_id: authContext.isBusiness ? null : authContext.userId || null,
            business_user_id: authContext.isBusiness ? authContext.userId : null,
            device_id: authContext.deviceId || null,
            activity_type: 'SEARCH',
            entity_type: 'SEARCH_QUERY',
            entity_id: normalizedQ,
            metadata: filtersMeta,
          },
        }).catch(() => {});
      }
    } catch (_) {}
  }

  return { items, total, query: normalizedQ };
}

/**
 * Retrieve recent search queries for authenticated user.
 *
 * @param {string} userId
 * @param {number} [limit=10]
 * @returns {Promise<object[]>}
 */
async function getRecentSearches(userId, limit = 10, isBusiness = false) {
  if (!userId) {
    throw ApiError.unauthorized('Authentication required to access recent searches.');
  }

  return repo.findRecentSearches(userId, limit, isBusiness);
}

/**
 * Retrieve aggregated popular search queries.
 *
 * @param {number} [limit=10]
 * @returns {Promise<object[]>}
 */
async function getPopularSearches(limit = 10, countryCode = 'GLOBAL') {
  return repo.findPopularSearches(limit, countryCode);
}

async function clearRecentSearches(userId, isBusiness = false) {
  if (!userId) throw ApiError.unauthorized('Authentication required to clear recent searches.');
  return repo.clearRecentSearches(userId, isBusiness);
}

module.exports = {
  getFilters: repo.getFilters,
  clearRecentSearches,
  extractSpecFilters,
  normalizeQuery,
  search,
  getRecentSearches,
  getPopularSearches,
};
