'use strict';

const request = require('supertest');
const { randomUUID } = require('node:crypto');
const db = require('../../src/config/database');
const app = require('../../src/app');
const storage = require('../../src/core/utils/supabaseStorage');
const media = require('../../src/core/repositories/mediaAsset.repository');
const tokens = require('../../src/core/utils/tokenService');

const qa = /^postgresql:\/\/[^/]+@127\.0\.0\.1:\d+\/camso_p2_test\?schema=employee\w+$/.test(process.env.DATABASE_URL || '');
const api = request(app);
const library = '/api/v1/assets';
const cms = '/api/v1/admin/assets';
const auth = token => ({ Authorization: 'Bearer ' + token });
const tag = 'QA-' + randomUUID();
const fixture = Buffer.from('%PDF-1.4\n% QA fixture only\n%%EOF');
const link = 'https://example.invalid/qa-preview';

(qa ? describe : describe.skip)('Asset library • isolated fixtures', () => {
  let editor, viewer, dealer, distributor, employee, user, sign, upload;
  const create = data => api.post(cms).set(auth(editor)).send({ title: tag, asset_type: 'LOGO', ...data });
  const patch = (id, body) => api.patch(cms + '/' + id).set(auth(editor)).send(body);
  const attach = id => api.post(cms + '/' + id + '/upload').set(auth(editor)).attach('file', fixture, 'qa.pdf');
  const download = id => api.get(library + '/' + id + '/download');
  const publish = id => patch(id, { is_published: true });
  async function draft(data) {
    const { body } = await create(data).expect(201);
    await attach(body.data.id).expect(200);
    return body.data.id;
  }

  beforeAll(async () => {
    upload = jest.spyOn(storage, 'uploadFileToSupabase').mockImplementation(async ({ folder }) => ({
      url: 'supabase://qa-private/' + folder + '/qa.pdf',
    }));
    sign = jest.spyOn(storage, 'createSignedDownloadUrl').mockResolvedValue(link);
    async function admin(role) {
      const account = await db.adminUser.create({ data: { role, password_hash: 'disabled', email: role + tag + '@example.test' } });
      return tokens.generateAdminAccessToken({ sub: account.id, role });
    }
    async function partner(role) {
      const account = await db.businessUser.create({ data: {
        role, email: role + tag + '@example.test', password_hash: 'disabled', status: 'ACTIVE',
        organization: { create: { name: tag, type: role, approval_status: 'APPROVED' } },
      } });
      return { ...account, token: tokens.generateBusinessAccessToken({ sub: account.id, org_id: account.organization_id, role }) };
    }
    editor = await admin('MARKETING');
    viewer = await admin('VIEWER');
    dealer = await partner('DEALER');
    distributor = await partner('DISTRIBUTOR');
    user = await db.user.create({ data: { is_guest: false } });
    employee = tokens.generateAccessToken({ sub: user.id, is_guest: false });
  });
  afterAll(async () => { jest.restoreAllMocks(); await db.$disconnect(); });

  it('rejects untrusted administrators, media injection and unsafe publication', async () => {
    await api.get(cms).expect(401);
    await api.post(cms).set(auth(viewer)).send({}).expect(403);
    await api.get(cms).set(auth(dealer.token)).expect(403);
    await api.get(cms).set(auth('demo_mode_admin_token')).expect(401);
    await create({ asset_type: 'MARKETING_ASSET', is_public: true }).expect(400);
    await create({ is_public: true, allowed_roles: ['DEALER'] }).expect(400);
    await create({ media_asset_id: tag }).expect(400);
    await create({ allowed_roles: ['SUPER_ADMIN'] }).expect(400);
    const { body: { data } } = await create({ is_public: true }).expect(201);
    await publish(data.id).expect(400);
    await api.post(cms + '/' + data.id + '/upload').set(auth(viewer)).attach('file', fixture, 'qa.pdf').expect(403);
    await api.post(cms + '/' + data.id + '/upload').set(auth(editor)).attach('file', Buffer.from('invalid'), 'qa.pdf').expect(400);
    expect(upload).not.toHaveBeenCalled();
  });

  it('shows only published public logos and signs preview and download separately', async () => {
    const id = await draft({ is_public: true });
    const route = cms + '/' + id;
    await download(id).expect(404);
    await api.get(route + '/preview').set(auth(viewer)).expect(403);
    await api.get(route + '/preview').set(auth(editor)).expect(200);
    expect((await api.get(library + '/logos')).text).not.toContain(id);
    await publish(id).expect(200);
    for (const path of [library + '/logos', library + '?category=LOGOS']) {
      const result = await api.get(path).expect(200);
      expect(result.body.data).toContainEqual(expect.objectContaining({ id, asset_type: 'LOGO', file_name: 'qa.pdf' }));
      expect(result.text).not.toMatch(/supabase:|allowed_roles|media_asset_id|qa-preview/);
    }
    expect((await download(id).expect(200)).body.data.download_url).toBe(link);
    expect(sign).toHaveBeenCalledWith(expect.stringContaining('/marketing-assets/'), 60);
    await patch(id, { title: tag + '-edited' }).expect(200);
    await download(id).expect(404);
    await publish(id).expect(200);
    await attach(id).expect(200);
    await download(id).expect(404);
    await publish(id).expect(200);
    await patch(id, { is_published: false }).expect(200);
    await download(id).expect(404);
    await api.delete(route).set(auth(editor)).expect(200);
    await api.get(route).set(auth(editor)).expect(404);
    await publish(id).expect(404);
    const logs = await db.auditLog.findMany({ where: { entity_id: id, entity_type: 'MARKETING_ASSET' } });
    expect(logs.map(row => row.action)).toEqual(expect.arrayContaining(['CREATE', 'UPDATE', 'PUBLISH', 'UNPUBLISH', 'DELETE']));
  });

  it('checks current business role and organization on every request, including downloads', async () => {
    const id = await draft({ asset_type: 'CAMPAIGN_MATERIAL', allowed_roles: ['DEALER'] });
    await publish(id).expect(200);
    const path = library + '?category=CAMPAIGN&q=' + tag;
    const result = await api.get(path).set(auth(dealer.token)).expect(200);
    expect(result.body.data.map(row => row.id)).toContain(id);
    await download(id).set(auth(dealer.token)).expect(200);
    const forgedPersona = tokens.generateBusinessAccessToken({
      sub: distributor.id, org_id: distributor.organization_id, role: 'DEALER',
    });
    sign.mockClear();
    for (const token of [null, distributor.token, employee, forgedPersona, 'demo_mode_dealer_token']) {
      const headers = token ? auth(token) : {};
      expect((await api.get(path).set(headers).expect(200)).body.meta.total).toBe(0);
      await download(id).set(headers).expect(404);
    }
    await db.businessOrganization.update({ where: { id: dealer.organization_id }, data: { approval_status: 'SUSPENDED' } });
    const approve = token => api.patch('/api/v1/admin/organizations/' + dealer.organization_id + '/status')
      .set(auth(token)).send({ approval_status: 'APPROVED' });
    await approve('demo_mode_admin_token').expect(401);
    const stale = await db.adminUser.create({ data: {
      role: 'VIEWER', email: 'former-editor' + tag + '@example.test', password_hash: 'disabled',
    } });
    await approve(tokens.generateAdminAccessToken({ sub: stale.id, role: 'CONTENT_ADMIN' })).expect(403);
    await download(id).set(auth(dealer.token)).expect(404);
    expect(sign).not.toHaveBeenCalled();
    const row = await db.marketingAsset.findUnique({ where: { id } });
    expect(await media.findById(row.media_asset_id)).toBeNull();
    await api.get('/api/v1/media/' + row.media_asset_id).expect(404);
    await api.get('/api/v1/admin/media/' + row.media_asset_id).set(auth(editor)).expect(404);
    await api.post('/api/v1/admin/testimonials').set(auth(editor)).send({ media_asset_id: row.media_asset_id }).expect(404);
  });

  it('requires an audience, hides restricted previews and invalidates stale editor roles', async () => {
    const id = await draft({ asset_type: 'SALES_PRESENTATION' });
    await publish(id).expect(400);
    await patch(id, { allowed_roles: ['DISTRIBUTOR'] }).expect(200);
    await publish(id).expect(200);
    await download(id).set(auth(distributor.token)).expect(200);
    await api.get(cms + '/' + id + '/preview').set(auth(distributor.token)).expect(403);
    const account = await db.adminUser.create({ data: {
      email: 'stale' + tag + '@example.test', role: 'VIEWER', password_hash: 'disabled',
    } });
    const stale = tokens.generateAdminAccessToken({ sub: account.id, role: 'CONTENT_ADMIN' });
    await api.patch(cms + '/' + id).set(auth(stale)).send({ is_published: false }).expect(403);
    await api.delete(cms + '/' + id).set(auth(stale)).expect(403);
    await patch(id, { is_published: false }).expect(200);
    await download(id).set(auth(distributor.token)).expect(404);
  });

  it('honors employee approval and immediate revocation for restricted logos', async () => {
    const id = await draft({ allowed_roles: ['EMPLOYEE'] });
    await publish(id).expect(200);
    await download(id).set(auth(employee)).expect(404);
    await db.employeeEntitlement.create({ data: { user_id: user.id, enabled: true } });
    expect((await api.get(library + '/logos').set(auth(employee))).text).not.toContain(id);
    expect((await api.get(library).set(auth(employee))).text).toContain(id);
    await download(id).set(auth(employee)).expect(200);
    await db.employeeEntitlement.update({ where: { user_id: user.id }, data: { enabled: false } });
    await download(id).set(auth(employee)).expect(404);
  });

  it('accepts Flutter category aliases and rejects arbitrary visibility filters', async () => {
    for (const category of ['LOGOS', 'MARKETING', 'CAMPAIGN', 'LAUNCH_KIT', 'PRESENTATION']) {
      await api.get(library).query({ category, page: 1, pageSize: 50 }).expect(200);
    }
    await api.get(library + '?role=DISTRIBUTOR').expect(400);
    await api.get(library + '?is_published=false').expect(400);
  });
});
