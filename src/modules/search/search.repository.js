'use strict';

/**
 * search.repository — Data access layer for product search, query logging, and popular searches.
 *
 * Implements PostgreSQL 6-tier search ranking:
 * 1. Exact PID
 * 2. Exact product name
 * 3. Prefix product name
 * 4. Category match
 * 5. Specification match
 * 6. Partial product-name or description match
 */

const prisma = require('../../config/database');
const { Prisma } = require('@prisma/client');

// Keep the dropdown values and the matching predicates on the same data sources.
const guidedKeys = new Map([
  ['vehicle model', ['vehicle model', 'vehicle']],
  ['equipment model', ['equipment model', 'equipment']],
  ['application type', ['application type', 'application']],
  ['industry segment', ['industry segment', 'industry']],
]);
const attributes = Prisma.sql`
  SELECT lower(replace(trim(ps.spec_key), '_', ' ')) AS key, trim(ps.spec_value) AS val
  FROM product_specifications ps WHERE ps.product_id = p.id
  UNION ALL SELECT 'equipment model', trim(unnest(p.compatible_equipment))
  UNION ALL SELECT 'application type', trim(unnest(p.applications))
`;

async function getFilters() {
  const [rows, categories] = await Promise.all([
    prisma.$queryRaw`
      SELECT DISTINCT a.key, a.val
      FROM products p JOIN categories c ON c.id = p.category_id
      CROSS JOIN LATERAL (${attributes}) a
      WHERE p.is_active AND c.is_active AND a.val <> ''
        AND a.key IN (${Prisma.join([...guidedKeys.values()].flat())})
    `,
    prisma.category.findMany({
      where: { is_active: true, products: { some: { is_active: true } } },
      select: { id: true, name: true, slug: true },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    }),
  ]);
  const options = { categories };
  for (const [key, aliases] of guidedKeys) {
    const values = rows.filter(row => aliases.includes(row.key)).map(row => row.val);
    options[key.replace(' ', '_') + 's'] = [...new Set(values)].sort();
  }
  return options;
}

/**
 * Execute 6-tier ranked product search in PostgreSQL.
 *
 * @param {{
 *   query?: string,
 *   categoryId?: string,
 *   specFilters?: Array<{ key: string, value: string }>,
 *   page?: number,
 *   pageSize?: number
 * }} params
 * @returns {Promise<{ items: object[], total: number }>}
 */
async function searchRankedProducts({
  query = '',
  categoryId = null,
  specFilters = [],
  page = 1,
  pageSize = 20,
}) {
  // Catalogue terms are literal text, including PostgreSQL LIKE metacharacters.
  const escapeLike = value => value.toLowerCase().replace(/[\\%_]/g, '\\$&');
  const normalizedQuery = (query || '').trim();
  const offset = (page - 1) * pageSize;

  // Build SQL conditions safely using Prisma.sql fragments
  const conditions = [Prisma.sql`p.is_active = true AND c.is_active = true`];

  if (categoryId) {
    conditions.push(
      Prisma.sql`(c.id = ${categoryId} OR c.slug = ${categoryId.toLowerCase()} OR LOWER(c.name) = ${categoryId.toLowerCase()})`
    );
  }

  if (Array.isArray(specFilters) && specFilters.length > 0) {
    for (const sf of specFilters) {
      const specKey = sf.key.toLowerCase();
      if (guidedKeys.has(specKey)) {
        const value = sf.value.toLowerCase();
        const match = sf.exact
          ? Prisma.sql`lower(a.val) = ${value}`
          : Prisma.sql`strpos(lower(a.val), ${value}) > 0`;
        conditions.push(Prisma.sql`EXISTS (
          SELECT 1 FROM (${attributes}) a
          WHERE a.key IN (${Prisma.join(guidedKeys.get(specKey))}) AND ${match}
        )`);
        continue;
      }
      const specVal = `%${escapeLike(sf.value)}%`;
      conditions.push(
        Prisma.sql`EXISTS (
          SELECT 1 FROM product_specifications ps
          WHERE ps.product_id = p.id
            AND LOWER(ps.spec_key) = ${specKey}
            AND LOWER(ps.spec_value) LIKE ${specVal}
        )`
      );
    }
  }

  let rankSelectSql;
  let orderSql;

  if (normalizedQuery) {
    const queryExact = normalizedQuery;
    const queryPrefix = `${escapeLike(normalizedQuery)}%`;
    const queryLike = `%${escapeLike(normalizedQuery)}%`;

    rankSelectSql = Prisma.sql`,
      CASE
        WHEN UPPER(p.pid) = UPPER(${queryExact}) THEN 1
        WHEN LOWER(p.name) = LOWER(${queryExact}) THEN 2
        WHEN LOWER(p.name) LIKE ${queryPrefix} THEN 3
        WHEN LOWER(c.name) LIKE ${queryLike} OR LOWER(c.slug) LIKE ${queryLike} THEN 4
        WHEN EXISTS (
          SELECT 1 FROM product_specifications ps
          WHERE ps.product_id = p.id
            AND (LOWER(ps.spec_value) LIKE ${queryLike} OR LOWER(ps.spec_key) LIKE ${queryLike})
        ) THEN 5
        WHEN LOWER(p.name) LIKE ${queryLike} OR (p.description IS NOT NULL AND LOWER(p.description) LIKE ${queryLike}) THEN 6
        ELSE 7
      END AS rank_tier
    `;

    // Only include products matching one of the 6 tiers
    conditions.push(Prisma.sql`(
      UPPER(p.pid) = UPPER(${queryExact})
      OR LOWER(p.name) LIKE ${queryLike}
      OR LOWER(c.name) LIKE ${queryLike}
      OR LOWER(c.slug) LIKE ${queryLike}
      OR (p.description IS NOT NULL AND LOWER(p.description) LIKE ${queryLike})
      OR EXISTS (
        SELECT 1 FROM product_specifications ps
        WHERE ps.product_id = p.id
          AND (LOWER(ps.spec_value) LIKE ${queryLike} OR LOWER(ps.spec_key) LIKE ${queryLike})
      )
    )`);

    orderSql = Prisma.sql`ORDER BY rank_tier ASC, p.name ASC, p.id ASC`;
  } else {
    rankSelectSql = Prisma.sql`, 1 AS rank_tier`;
    orderSql = Prisma.sql`ORDER BY p.name ASC, p.id ASC`;
  }

  const whereSql = Prisma.sql`WHERE ${Prisma.join(conditions, ' AND ')}`;

  // 1. Get total count
  const countResult = await prisma.$queryRaw(
    Prisma.sql`
      SELECT COUNT(DISTINCT p.id)::int as total
      FROM products p
      JOIN categories c ON p.category_id = c.id
      ${whereSql}
    `
  );
  const total = countResult[0]?.total || 0;

  if (total === 0) {
    return { items: [], total: 0 };
  }

  // 2. Fetch ranked product IDs with pagination
  const rankedRows = await prisma.$queryRaw(
    Prisma.sql`
      SELECT p.id ${rankSelectSql}
      FROM products p
      JOIN categories c ON p.category_id = c.id
      ${whereSql}
      ${orderSql}
      LIMIT ${pageSize} OFFSET ${offset}
    `
  );

  const matchingIds = rankedRows.map((r) => r.id);

  // 3. Hydrate full product relations (category, images, specifications)
  const products = await prisma.product.findMany({
    where: { id: { in: matchingIds } },
    include: {
      category: {
        select: { id: true, name: true, slug: true, parent_id: true },
      },
      images: {
        orderBy: [
          { is_primary: 'desc' },
          { sort_order: 'asc' },
        ],
      },
      specifications: {
        orderBy: [
          { spec_type: 'asc' },
          { sort_order: 'asc' },
        ],
      },
    },
  });

  // Preserve the exact PostgreSQL ranking tier order
  const productMap = new Map(products.map((p) => [p.id, p]));
  const rankTierMap = new Map(rankedRows.map((r) => [r.id, r.rank_tier]));

  const items = matchingIds
    .map((id) => {
      const prod = productMap.get(id);
      if (!prod) return null;
      return {
        ...prod,
        rank_tier: rankTierMap.get(id) ?? null,
      };
    })
    .filter(Boolean);

  return { items, total };
}

/**
 * Log a search query execution to search_logs.
 *
 * @param {{
 *   userId?: string | null,
 *   deviceId?: string | null,
 *   queryText: string,
 *   filters?: object | null,
 *   resultsCount: number
 * }} params
 * @returns {Promise<import('@prisma/client').SearchLog>}
 */
async function logSearch({
  countryCode = 'GLOBAL', isBusiness = false, userId = null, deviceId = null,
  queryText, filters = null, resultsCount = 0,
}) {
  return prisma.searchLog.create({
    data: {
      user_id:       isBusiness ? null : userId || null,
      business_user_id: isBusiness ? userId : null,
      country_code: countryCode,
      device_id:     deviceId || null,
      query_text:    queryText,
      filters:       filters || undefined,
      results_count: resultsCount,
    },
  });
}

/**
 * Atomically increment hit_count for popular search terms.
 *
 * Uses PostgreSQL ON CONFLICT for concurrency safety.
 *
 * @param {string} queryText
 * @returns {Promise<void>}
 */
async function incrementPopularSearch(queryText, countryCode = 'GLOBAL') {
  const normalized = queryText.trim().toLowerCase();
  if (!normalized) return;

  // One atomic upsert keeps legacy global and regional counts in sync.
  const countries = countryCode === 'GLOBAL' ? ['GLOBAL'] : ['GLOBAL', countryCode];
  await prisma.$executeRaw(
    Prisma.sql`
      INSERT INTO popular_searches (query_text, country_code, hit_count, last_updated)
      VALUES ${Prisma.join(countries.map(code => Prisma.sql`(${normalized}, ${code}, 1, NOW())`))}
      ON CONFLICT (query_text, country_code)
      DO UPDATE SET hit_count = popular_searches.hit_count + 1, last_updated = NOW();
    `
  );
}

/**
 * Retrieve recent search queries for a specific user.
 *
 * Scoped strictly to authenticated user_id; de-duplicated with latest search timestamp.
 *
 * @param {string} userId
 * @param {number} [limit=10]
 * @returns {Promise<Array<{ query_text: string, last_searched_at: Date, results_count: number }>>}
 */
async function findRecentSearches(userId, limit = 10, isBusiness = false) {
  return prisma.$queryRaw(
    Prisma.sql`
      SELECT 
        query_text, 
        MAX(created_at) as last_searched_at, 
        MAX(results_count)::int as results_count
      FROM search_logs
      WHERE ${isBusiness ? Prisma.sql`business_user_id` : Prisma.sql`user_id`} = ${userId}
      GROUP BY query_text
      ORDER BY last_searched_at DESC
      LIMIT ${limit}
    `
  );
}

/**
 * Retrieve top popular search queries aggregated across all users.
 *
 * @param {number} [limit=10]
 * @returns {Promise<Array<{ query_text: string, hit_count: number, last_updated: Date }>>}
 */
async function findPopularSearches(limit = 10, countryCode = 'GLOBAL') {
  return prisma.popularSearch.findMany({
    where: { country_code: countryCode },
    select: { query_text: true, hit_count: true, last_updated: true },
    orderBy: [
      { hit_count: 'desc' },
      { last_updated: 'desc' },
      { query_text: 'asc' },
    ],
    take: limit,
  });
}

// Unlink the personal history while preserving anonymous catalogue metrics.
async function clearRecentSearches(userId, isBusiness) {
  const { count } = await prisma.searchLog.updateMany({
    where: isBusiness ? { business_user_id: userId } : { user_id: userId },
    data: { user_id: null, business_user_id: null, device_id: null },
  });
  return { cleared: count };
}

module.exports = {
  getFilters,
  clearRecentSearches,
  searchRankedProducts,
  logSearch,
  incrementPopularSearch,
  findRecentSearches,
  findPopularSearches,
};
