'use strict';

const { randomUUID } = require('node:crypto');
const request = require('supertest');
const app = require('../../src/app');
const prisma = require('../../src/config/database');
const { generateAccessToken, generateBusinessAccessToken } = require('../../src/core/utils/tokenService');

const base = '/api/v1/search';
const api = request(app);
const tag = randomUUID();
const testDb = process.env.DATABASE_URL?.split('?')[0].endsWith('/camso_p2_test');

describe('Discovery request validation', () => {
  it.each(['country=IND', 'country=IN&region=FR', 'region=1!', 'vehicle_model=a&vehicle_model=b'])(
    'rejects invalid or ambiguous input %s', async query => {
      await api.get(base + '?' + query).expect(400);
    });
  it('requires authentication to clear history', async () => {
    await api.delete(base + '/recent').set('X-Device-Id', tag).expect(401);
  });
});

// Creates test-only fixtures. Never run against the shared catalogue.
(testDb ? describe : describe.skip)('Discovery with isolated PostgreSQL', () => {
  afterAll(async () => {
    // Only remove records created under this run's random identifier.
    await prisma.product.deleteMany({ where: { category: { slug: tag } } });
    await prisma.category.deleteMany({ where: { slug: tag } });
    await prisma.searchLog.deleteMany({ where: { query_text: { in: [tag, tag + 'history'] } } });
    await prisma.popularSearch.deleteMany({ where: { query_text: { in: [tag, tag + 'history'] } } });
    await prisma.businessUser.deleteMany({ where: { email: tag + '@example.test' } });
    await prisma.businessOrganization.deleteMany({ where: { name: tag } });
    await prisma.user.deleteMany({ where: { display_name: tag } });
    await prisma.$disconnect();
  });

  it('derives active options and combines direct, Flutter and legacy filters', async () => {
    const category = await prisma.category.create({ data: { name: tag, slug: tag } });
    const product = await prisma.product.create({ data: {
      category_id: category.id, name: tag, slug: tag, pid: tag,
      applications: [tag, tag, '  '], compatible_equipment: [tag],
      specifications: { create: [
        { spec_key: 'Vehicle Model', spec_value: tag },
        { spec_key: 'industry_segment', spec_value: tag },
      ] },
    } });
    await prisma.product.create({ data: {
      category_id: category.id, name: tag + 'x', slug: tag + 'x', pid: tag + 'x',
      is_active: false, applications: [tag + 'hidden'],
    } });
    const { body: { data } } = await api.get(base + '/filters').expect(200);
    expect((await api.get(base + '/guided-options').expect(200)).body.data).toEqual(data);
    for (const key of ['vehicle_models', 'equipment_models', 'industry_segments', 'application_types']) {
      expect(data[key].filter(v => v === tag)).toHaveLength(1);
    }
    expect(data.application_types).not.toContain(tag + 'hidden');
    expect(data.categories).toContainEqual(expect.objectContaining({ id: category.id }));
    // A single underscore occurs literally in industry_segment at tier 5.
    const single = await api.get(base).query({ category: category.id, q: '_' }).expect(200);
    expect(single.body.data.items[0]).toMatchObject({ id: product.id, rank_tier: 5 });
    for (const q of ['%', '__']) {
      const literal = await api.get(base).query({ category: category.id, q }).expect(200);
      expect(literal.body.data.items).toEqual([]);
    }
    const filters = { category: category.id, spec_vehicle_model: tag.toUpperCase(),
      spec_industry_segment: tag, equipment_model: tag, application_type: tag };
    const result = await api.get(base).query(filters).expect(200);
    expect(result.body.data.items.map(p => p.id)).toEqual([product.id]);
    const empty = await api.get(base).query({ ...filters, application_type: '%' }).expect(200);
    expect(empty.body.data.items).toEqual([]);
  });

  it('counts concurrent searches globally once and separately per country', async () => {
    await Promise.all(['fr', 'FR', 'de'].map(country =>
      api.get(base).query({ q: tag, country }).expect(200)));
    for (const [query, count] of [['region=fr', 2], ['country=DE', 1], ['', 3]]) {
      const res = await api.get(base + '/popular?limit=20&' + query).expect(200);
      expect(res.body.data).toContainEqual(expect.objectContaining({ query_text: tag, hit_count: count }));
    }
    expect(await prisma.searchLog.count({ where: { query_text: tag, country_code: 'FR' } })).toBe(2);
    const analytics = require('../../src/modules/analytics/analytics.repository');
    const top = await analytics.getTopSearches(50);
    expect(top.filter(row => row.query_text === tag)).toEqual([
      expect.objectContaining({ hit_count: 3 }),
    ]);
  });

  it('clears only the authenticated history even on a shared device', async () => {
    const user = await prisma.user.create({ data: { is_guest: true, display_name: tag } });
    const partner = await prisma.businessUser.create({ data: {
      role: 'DEALER', email: tag + '@example.test', password_hash: 'disabled',
      organization: { create: { name: tag, type: 'DEALER' } },
    } });
    const guest = generateAccessToken({ sub: user.id, is_guest: true });
    const dealer = generateBusinessAccessToken({ sub: partner.id, role: partner.role, org_id: partner.organization_id });
    const recent = base + '/recent';
    for (const token of [guest, dealer]) {
      await api.get(base).query({ q: tag + 'history' }).auth(token, { type: 'bearer' })
        .set('X-Device-Id', tag).expect(200);
    }
    for (const token of [guest, dealer]) {
      const history = () => api.get(recent).auth(token, { type: 'bearer' }).expect(200);
      expect((await history()).body.data).toHaveLength(1);
      for (const cleared of [1, 0]) {
        const res = await api.delete(recent).auth(token, { type: 'bearer' }).expect(200);
        expect(res.body.data).toEqual({ cleared });
      }
      expect((await history()).body.data).toEqual([]);
    }
    expect(await prisma.searchLog.count({ where: { device_id: tag } })).toBe(0);
  });
});
