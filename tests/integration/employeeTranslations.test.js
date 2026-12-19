'use strict';

const request = require('supertest');
const app = require('../../src/app');
const db = require('../../src/config/database');
const { generateAccessToken, generateAdminAccessToken } = require('../../src/core/utils/tokenService');
const storage = require('../../src/core/utils/supabaseStorage');
const { randomUUID } = require('node:crypto');

const api = request(app);
const base = '/api/v1';
const portal = base + '/business/employee/portal';
const translations = base + '/admin/translations';
const key = 'employee_engineering_contacts';
const tag = randomUUID();
const qa = /^postgresql:\/\/[^/]+@127\.0\.0\.1:\d+\/camso_p2_test\?schema=employee\w+$/.test(process.env.DATABASE_URL || '');
const auth = token => ({ Authorization: 'Bearer ' + token });
const asUser = user => generateAccessToken({ sub: user.id, is_guest: user.is_guest });

(qa ? describe : describe.skip)('Employee and translation access on disposable PostgreSQL', () => {
  let user, guest, token, owner, editor, viewer, admin, doc, download, grant;
  const entry = { language_code: 'xx', entity_type: 'APP_STRING', entity_id: 'qa.' + tag, field: 'value', value: 'QA' };
  const put = (session, data) => api.put(translations).set(auth(session)).send(data);
  const toggle = enabled => api.put(grant).set(auth(owner)).send({ enabled });

  beforeAll(async () => {
    async function makeAdmin(role) {
      return db.adminUser.create({ data: { email: role + tag + '@example.test', role, password_hash: 'disabled' } });
    }
    admin = await makeAdmin('SUPER_ADMIN');
    owner = generateAdminAccessToken({ sub: admin.id, role: admin.role });
    const content = await makeAdmin('CONTENT_ADMIN');
    editor = generateAdminAccessToken({ sub: content.id, role: content.role });
    const reader = await makeAdmin('VIEWER');
    viewer = generateAdminAccessToken({ sub: reader.id, role: reader.role });
    user = await db.user.create({ data: { is_guest: false } });
    guest = await db.user.create({ data: { is_guest: true } });
    token = asUser(user);
    grant = base + '/admin/employee-entitlements/' + user.id;
    await db.language.upsert({ where: { code: 'xx' }, update: {}, create: { code: 'xx', name: 'QA' } });
    doc = await db.document.create({ data: {
      document_type: 'TECHNICAL_GUIDE', access_level: 'EMPLOYEE', is_published: false,
      files: { create: { language_code: 'en', media_asset: { create: {
        url: 'supabase://private/documents/' + tag, filename: 'qa.pdf', mime_type: 'application/pdf', size_bytes: 1,
      } } } },
    } });
    download = base + '/documents/' + doc.id + '/download';
  });

  afterAll(async () => {
    jest.restoreAllMocks();
    await db.$disconnect();
  });

  it('rejects anonymous, ordinary, guest, claimed employee and demo identities', async () => {
    await api.get(portal).expect(401);
    for (const session of [token, asUser(guest), generateAccessToken({ sub: user.id, role: 'EMPLOYEE', is_guest: false }),
      'demo_mode_employee_token', 'demo_mode_admin_token']) {
      await api.get(portal).set(auth(session)).expect(403);
    }
    await api.put(grant).set(auth(editor)).send({ enabled: true }).expect(403);
    await api.put(grant).set(auth(token)).send({ enabled: true }).expect(403);
    await api.put(grant).set(auth('demo_mode_admin_token')).send({ enabled: true }).expect(401);
    await api.put(grant).set(auth(owner)).send({ enabled: 'true' }).expect(400);
    await api.put(base + '/admin/employee-entitlements/' + guest.id).set(auth(owner)).send({ enabled: true }).expect(400);
  });

  it('cannot self-approve through registration or profile fields', async () => {
    const fields = { employee_entitlement: { enabled: true }, business_type: 'EMPLOYEE', role: 'EMPLOYEE' };
    const signup = await api.post(base + '/auth/register').send({
      ...fields, email: tag + '@example.test', password: randomUUID() + 'Qa1!',
    });
    expect([201, 400, 422]).toContain(signup.status);
    if (signup.status === 201) await api.get(portal).set(auth(signup.body.data.access_token)).expect(403);
    const patch = await api.patch(base + '/users/me').set(auth(token)).send({ ...fields, display_name: 'QA' });
    expect([200, 400, 422]).toContain(patch.status);
    await api.get(portal).set(auth(token)).expect(403);
    expect(await db.employeeEntitlement.count({ where: { user_id: user.id } })).toBe(0);
  });

  it('approves an active account and returns empty states until publication', async () => {
    await toggle(true).expect(200);
    const result = await api.get(portal).set(auth(token)).expect(200);
    expect(result.body.data).toEqual({ documents: [], engineering_contacts: [] });
    await api.get(download).set(auth(token)).expect(404);
  });

  it('blocks reusing employee media on public records and suppresses restricted bookmark URLs', async () => {
    const file = await db.documentFile.findFirstOrThrow({ where: { document_id: doc.id } });
    const media_asset_id = file.media_asset_id;
    await api.post(base + '/admin/testimonials').set(auth(editor)).send({ media_asset_id }).expect(404);
    const product = await db.product.findFirstOrThrow({ where: { is_active: true } });
    await api.post(base + '/admin/products/' + product.id + '/images').set(auth(editor))
      .send({ media_asset_id, url: 'https://example.invalid/qa.png' }).expect(404);

    const url = 'https://example.invalid/' + tag;
    const restricted = await db.document.create({ data: {
      document_type: 'TECHNICAL_GUIDE', access_level: 'DEALER', is_published: true,
      files: { create: { language_code: 'en', media_asset: { create: {
        url, filename: 'qa.pdf', mime_type: 'application/pdf', size_bytes: 1,
      } } } },
    } });
    const bookmark = await api.post(base + '/bookmarks').set(auth(token))
      .send({ target_type: 'DOCUMENT', document_id: restricted.id }).expect(201);
    expect(bookmark.text).not.toContain(url);
    const list = await api.get(base + '/bookmarks').set(auth(token)).expect(200);
    expect(list.text).toContain(restricted.id);
    expect(list.text).not.toContain(url);
    await db.document.update({ where: { id: restricted.id }, data: { is_published: false } });
    expect((await api.get(base + '/bookmarks').set(auth(token)).expect(200)).text).not.toContain(restricted.id);
  });

  it('keeps employee documents and contacts out of public endpoints and bookmarks', async () => {
    await api.patch(base + '/admin/documents/' + doc.id).set(auth(editor)).send({ is_published: true }).expect(200);
    await api.put(base + '/admin/content/' + key).set(auth(editor))
      .send({ content: { contacts: [{ name: tag, extra: 'omit' }] }, is_active: true }).expect(200);
    await api.get(base + '/content/' + key).expect(404);
    expect((await api.get(base + '/content').expect(200)).text).not.toContain(tag);
    await api.get(base + '/admin/content/' + key).set(auth('demo_mode_admin_token')).expect(401);
    await api.get(base + '/documents/' + doc.id).expect(404);
    expect((await api.get(base + '/documents').expect(200)).text).not.toContain(doc.id);
    await api.post(base + '/bookmarks').set(auth(token)).send({ target_type: 'DOCUMENT', document_id: doc.id }).expect(404);
    const product = await db.product.findFirstOrThrow({ where: { is_active: true } });
    const mixed = await api.post(base + '/bookmarks').set(auth(token))
      .send({ target_type: 'PRODUCT', product_id: product.id, document_id: doc.id });
    expect([200, 201]).toContain(mixed.status);
    expect(mixed.text).not.toContain(doc.id);
    expect((await api.get(base + '/bookmarks').set(auth(token)).expect(200)).text).not.toContain(doc.id);
    await api.patch(base + '/admin/documents/' + doc.id).set(auth(owner)).send({ access_level: 'PUBLIC' }).expect(400);
    const result = await api.get(portal).set(auth(token)).expect(200);
    expect(result.body.data.engineering_contacts).toEqual([{ name: tag }]);
    expect(result.body.data.documents[0].download_url).toBe(download + '?lang=en');
    expect(result.text).not.toContain('supabase://');
  });

  it('authorizes private signing only while entitlement and account remain active', async () => {
    const sign = jest.spyOn(storage, 'createSignedDownloadUrl').mockResolvedValue('https://example.invalid/file');
    await api.get(download).expect(401);
    for (const session of [owner, asUser(guest), 'demo_mode_employee_token', 'demo_mode_admin_token']) {
      await api.get(download).set(auth(session)).expect(403);
    }
    await api.get(download).set(auth(token)).expect(200);
    expect(sign).toHaveBeenCalledWith(expect.any(String), 60);
    await db.user.update({ where: { id: user.id }, data: { is_active: false } });
    await api.get(portal).set(auth(token)).expect(403);
    await api.get(download).set(auth(token)).expect(403);
    await db.user.update({ where: { id: user.id }, data: { is_active: true } });
    await toggle(false).expect(200);
    await api.get(portal).set(auth(token)).expect(403);
    await api.get(download).set(auth(token)).expect(403);
    expect(sign).toHaveBeenCalledTimes(1);
    const events = await db.auditLog.findMany({ where: { actor_id: admin.id, entity_id: user.id,
      entity_type: 'EMPLOYEE_ENTITLEMENT' }, orderBy: { created_at: 'asc' } });
    expect(events.map(e => e.details.enabled)).toEqual([true, false]);
  });

  it('denies translation writes for anonymous, ordinary, viewer, stale and demo accounts', async () => {
    await api.put(translations).send(entry).expect(401);
    await api.get(translations).query({ language_code: 'xx' }).set(auth(token)).expect(403);
    await put(token, entry).expect(403);
    await put(viewer, entry).expect(403);
    await put('demo_mode_admin_token', entry).expect(401);
    await put(generateAdminAccessToken({ sub: admin.id, role: 'CONTENT_ADMIN' }), entry).expect(403);
    expect(await db.translation.count({ where: { entity_id: entry.entity_id } })).toBe(0);
  });

  it('denies revoked administrators even when their original token is unexpired', async () => {
    const inactive = await db.adminUser.create({ data: {
      email: 'revoked' + tag + '@example.test', role: 'SUPER_ADMIN', password_hash: 'disabled', is_active: false,
    } });
    const session = generateAdminAccessToken({ sub: inactive.id, role: inactive.role });
    await put(session, entry).expect(403);
    await api.put(grant).set(auth(session)).send({ enabled: true }).expect(403);
    await api.get(portal).set(auth(token)).expect(403);
  });

  it('validates locale, entity, field, value and input shape', async () => {
    for (const bad of [{ language_code: 'zz' }, { field: 'access_level' }, { value: ' ' },
      { value: 'a'.repeat(10001) }, { entity_type: 'USER' }, { extra: true }]) {
      await put(editor, { ...entry, ...bad }).expect(400);
    }
    await put(editor, { ...entry, entity_type: 'DOCUMENT', field: 'title' }).expect(404);
  });

  it('supports new languages, key search, upserts and transactional audit records', async () => {
    const created = await put(editor, entry).expect(200);
    await put(owner, { ...entry, value: 'QA update' }).expect(200);
    const result = await api.get(translations).set(auth(viewer)).query({ language_code: 'XX', q: tag }).expect(200);
    expect(result.body.data).toEqual([{ ...entry, id: created.body.data.id, value: 'QA update' }]);
    expect(result.body.meta.total).toBe(1);
    expect(await db.auditLog.count({ where: { entity_id: created.body.data.id, entity_type: 'TRANSLATION' } })).toBe(2);
    await put(editor, { ...entry, entity_type: 'DOCUMENT', entity_id: doc.id, field: 'title' }).expect(200);
    await toggle(true).expect(200);
    const result2 = await api.get(portal + '?lang=xx').set(auth(token)).expect(200);
    expect(result2.body.data.documents[0].title).toBe('QA');
  });
});
