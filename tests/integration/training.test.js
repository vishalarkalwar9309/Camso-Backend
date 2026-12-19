'use strict';

const app = require('../../src/app');
const api = require('supertest')(app);
const { randomUUID } = require('node:crypto');
const db = require('../../src/config/database');
const tokens = require('../../src/core/utils/tokenService');
const storage = require('../../src/core/utils/supabaseStorage');
const media = require('../../src/core/repositories/mediaAsset.repository');

const qa = /^postgresql:\/\/[^/]+@127\.0\.0\.1:\d+\/camso_p2_test\?schema=employee\w+$/.test(process.env.DATABASE_URL || '');
const tag = 'QA-' + randomUUID();
const root = '/api/v1/training';
const cms = '/api/v1/admin/training/modules';
const auth = token => ({ Authorization: 'Bearer ' + token });
const fixture = () => ({
  title: tag, allowed_roles: ['DISTRIBUTOR', 'EMPLOYEE'], passing_percent: 100, allow_retry: true,
  certification_enabled: true, certificate_title: tag + '-credential',
  translations: { xx: { title: 'QA localized' } },
  lessons: [
    { title: 'QA optional', content: 'QA', sort_order: 2, is_required: false, is_published: true },
    { title: 'QA required', content: 'QA', sort_order: 1, is_required: true, is_published: true },
    { title: 'QA hidden', is_required: false, is_published: false },
  ],
  questions: [
    { prompt: 'QA single', options: ['a', 'b'], correct_indices: [1], sort_order: 1 },
    { prompt: 'QA multiple', options: ['a', 'b', 'c'], correct_indices: [0, 2], sort_order: 2 },
  ],
});

(qa ? describe : describe.skip)('Training • isolated fixtures', () => {
  let editor, viewer, first, second, dealer, employee, user, sign;
  async function partner(role) {
    const p = await db.businessUser.create({ data: {
      email: randomUUID() + '@example.test', password_hash: 'disabled', role, status: 'ACTIVE',
      organization: { create: { type: role, name: tag, approval_status: 'APPROVED' } },
    } });
    return { ...p, token: tokens.generateBusinessAccessToken({ sub: p.id, role, org_id: p.organization_id }) };
  }
  async function admin(role) {
    const account = await db.adminUser.create({ data: { email: role + tag + '@example.test', password_hash: 'disabled', role } });
    return tokens.generateAdminAccessToken({ sub: account.id, role });
  }
  const create = async data => (await api.post(cms).set(auth(editor)).send(data).expect(201)).body.data;
  const publish = (m, is_published = true) => api.patch(cms + '/' + m.id).set(auth(editor)).send({ revision: m.revision, is_published });
  const get = (m, actor = first.token) => api.get(root + '/modules/' + m.id).set(auth(actor));
  const complete = (m, token = first.token) => api.post(root + '/lessons/' + m.lessons[1].id + '/complete')
    .set(auth(token)).send({ module_id: m.id });
  const answers = m => ({ [m.questions[0].id]: '1', [m.questions[1].id]: ['2', '0'] });
  const assess = (m, body, token = first.token) => api.post(root + '/modules/' + m.id + '/assess').set(auth(token)).send(body);

  beforeAll(async () => {
    await db.language.upsert({ where: { code: 'xx' }, update: {}, create: { code: 'xx', name: 'QA' } });
    editor = await admin('CONTENT_ADMIN');
    viewer = await admin('VIEWER');
    first = await partner('DISTRIBUTOR');
    second = await partner('DISTRIBUTOR');
    dealer = await partner('DEALER');
    user = await db.user.create({ data: { is_guest: false } });
    employee = tokens.generateAccessToken({ sub: user.id, is_guest: false });
    jest.spyOn(storage, 'uploadFileToSupabase').mockImplementation(async ({ folder }) => ({ url: 'supabase://qa/' + folder + '/test.mp4' }));
    sign = jest.spyOn(storage, 'createSignedDownloadUrl').mockResolvedValue('https://example.invalid/qa-video');
  });
  afterAll(async () => { jest.restoreAllMocks(); await db.$disconnect(); });

  it('restricts editorial writes and rejects unconfigured grading, missing lessons and invalid keys', async () => {
    await api.post(cms).set(auth(viewer)).send(fixture()).expect(403);
    await api.get(cms).set(auth(first.token)).expect(403);
    await api.get(cms).set(auth('demo_mode_admin_token')).expect(401);
    for (const change of [{ passing_percent: null }, { allow_retry: null }, { lessons: [] }, { certificate_title: null }]) {
      await publish(await create({ ...fixture(), ...change })).expect(400);
    }
    const invalid = fixture();
    invalid.questions[0].correct_indices = [0, 1];
    await api.post(cms).set(auth(editor)).send(invalid).expect(400);
    invalid.questions[0].correct_indices = [2];
    await api.post(cms).set(auth(editor)).send(invalid).expect(400);
  });

  it('filters roles, drafts and unpublished lessons, localizes and strips answers', async () => {
    const m = await create(fixture());
    await api.get(root + '/modules').expect(401);
    await get(m).expect(404);
    await publish(m).expect(200);
    await get(m, dealer.token).expect(404);
    await get(m, 'demo_mode_distributor_token').expect(403);
    await get(m, employee).expect(403);
    const listed = await api.get(root + '/modules?lang=xx').set(auth(first.token)).expect(200);
    expect(listed.body.data.find(item => item.id === m.id).title).toBe('QA localized');
    const res = await get(m).expect(200);
    expect(res.body.data.lessons.map(l => l.title)).toEqual(['QA required', 'QA optional']);
    expect(res.text).not.toMatch(/correct_indices|learner_key|video_media_asset_id|QA hidden/);
    const quiz = await api.get(root + '/modules/' + m.id + '/quiz').set(auth(first.token)).expect(200);
    expect(quiz.text).not.toMatch(/correct|answers/);
    await api.post(root + '/lessons/' + m.lessons[0].id + '/complete').set(auth(first.token)).send({}).expect(404);
    await complete(m, dealer.token).expect(404);
  });

  it('isolates concurrent completions, blocks impersonation and checks required lessons', async () => {
    const m = await create(fixture());
    await publish(m).expect(200);
    await assess(m, { answers: answers(m) }).expect(409);
    const path = root + '/lessons/' + m.lessons[1].id + '/complete';
    await api.post(path).set(auth(first.token)).send({ user_id: second.id }).expect(400);
    await api.post(path).set(auth(first.token)).send({ module_id: 'other' }).expect(404);
    await Promise.all([complete(m).expect(200), complete(m).expect(200)]);
    expect(await db.trainingProgress.count({ where: { lesson_id: m.lessons[1].id } })).toBe(1);
    expect((await get(m)).body.data.progress_percent).toBe(50);
    expect((await get(m, second.token)).body.data.progress_percent).toBe(0);
    await assess(m, { answers: answers(m) }, second.token).expect(409);
  });

  it('validates answers and computes exact server-side scores without exposing the key', async () => {
    const m = await create(fixture());
    await publish(m).expect(200);
    await complete(m).expect(200);
    const a = answers(m);
    for (const body of [{ answers: a, score: 100 }, { answers: {} }, { answers: { ...a, other: '1' } },
      { answers: { ...a, [m.questions[0].id]: '8' } }, { answers: { ...a, [m.questions[1].id]: ['2','2'] } }]) {
      await assess(m, body).expect(400);
    }
    const failed = await assess(m, { answers: { ...a, [m.questions[0].id]: '0' } }).expect(200);
    expect(failed.body.data).toMatchObject({ score: 1, max_score: 2, passed: false });
    expect(failed.text).not.toMatch(/correct|answers/);
    expect(await db.trainingCertification.count({ where: { module_id: m.id } })).toBe(0);
    const success = await api.post(root + '/quizzes/' + m.id + '/submit').set(auth(first.token)).send({ answers: a }).expect(200);
    expect(success.body.data.passed).toBe(true);
  });

  it('deduplicates concurrent attempts, handles idempotency conflicts and isolates certificates', async () => {
    const m = await create({ ...fixture(), allow_retry: false });
    await publish(m).expect(200);
    await complete(m).expect(200);
    const a = answers(m);
    const submit = () => assess(m, { answers: a }).set('Idempotency-Key', tag).expect(200);
    const results = await Promise.all([submit(), submit(), submit()]);
    expect(new Set(results.map(r => r.body.data.submission_id)).size).toBe(1);
    await assess(m, { answers: { ...a, [m.questions[0].id]: '0' } }).set('Idempotency-Key', tag).expect(409);
    await assess(m, { answers: a }).set('Idempotency-Key', 'new').expect(409);
    expect(await db.trainingSubmission.count({ where: { module_id: m.id } })).toBe(1);
    expect(await db.trainingCertification.count({ where: { module_id: m.id } })).toBe(1);
    const certs = token => api.get(root + '/certificates').set(auth(token));
    expect((await certs(first.token)).text).toContain(m.id);
    expect((await certs(second.token)).text).not.toContain(m.id);
    await publish(m, false).expect(200);
    expect((await certs(first.token)).text).not.toContain(m.id);
    await assess(m, { answers: a }).expect(404);
  });

  it('uses the configured cutoff and deduplicates Flutter submissions without a request key', async () => {
    const m = await create({ ...fixture(), passing_percent: 50 });
    await publish(m).expect(200);
    await complete(m).expect(200);
    const partial = { ...answers(m), [m.questions[0].id]: '0' };
    const send = () => api.post(root + '/assessments/' + m.id + '/submit').set(auth(first.token))
      .send({ answers: partial }).expect(200);
    const [a, b] = await Promise.all([send(), send()]);
    expect(a.body.data).toMatchObject({ score: 1, passed: true, submission_id: b.body.data.submission_id });
    await assess(m, { answers: answers(m) }).expect(200);
    expect(await db.trainingCertification.count({ where: { module_id: m.id } })).toBe(1);
    const revised = await api.put(cms + '/' + m.id).set(auth(editor))
      .send({ ...fixture(), revision: m.revision }).expect(200);
    await get(m).expect(404);
    await publish(revised.body.data).expect(200);
    await assess(m, { answers: partial, revision: m.revision }).expect(409);
    expect((await get(m)).body.data.progress_percent).toBe(0);
  });

  it('restricts video signing, resume updates and revoked employee access', async () => {
    const m = await create(fixture());
    const lesson = m.lessons[1];
    const path = root + '/lessons/' + lesson.id;
    const upload = cms + '/' + m.id + '/lessons/' + lesson.id + '/video';
    await api.post(upload).set(auth(editor)).attach('file', Buffer.from('invalid'), 'qa.mp4').expect(400);
    const updated = await api.post(upload).set(auth(editor)).attach('file', Buffer.from('0000ftypisomQA'), 'qa.mp4').expect(200);
    const video = token => api.get(path + '/video').set(auth(token));
    await video(first.token).expect(404);
    await publish(updated.body.data).expect(200);
    await db.employeeEntitlement.create({ data: { user_id: user.id, enabled: true } });
    sign.mockClear();
    await video(dealer.token).expect(404);
    expect(sign).not.toHaveBeenCalled();
    await video(employee).expect(200);
    expect(sign).toHaveBeenCalledWith(expect.stringContaining('/training-videos/'), 60);
    const record = await db.trainingLesson.findUnique({ where: { id: lesson.id } });
    expect(await media.findById(record.video_media_asset_id)).toBeNull();
    await api.get('/api/v1/media/' + record.video_media_asset_id).expect(404);
    await api.post(path + '/progress').set(auth(employee)).send({ position_seconds: 10 }).expect(200);
    expect((await get(m, employee)).body.data.lessons[0]).toMatchObject({ resume_position_seconds: 10, is_completed: false });
    await db.employeeEntitlement.update({ where: { user_id: user.id }, data: { enabled: false } });
    await video(employee).expect(403);
    await complete(m, employee).expect(403);
  });

  it('edits and archives modules with scoped child IDs and audit records', async () => {
    const m = await create(fixture());
    const other = await create(fixture());
    const data = { ...fixture(), revision: m.revision };
    const update = body => api.put(cms + '/' + m.id).set(auth(editor)).send(body);
    data.lessons[0].id = other.lessons[0].id;
    await update(data).expect(404);
    data.lessons[0].id = m.lessons[0].id;
    const updated = await update(data).expect(200);
    await update(data).expect(409);
    await publish(updated.body.data).expect(200);
    await api.delete(cms + '/' + m.id).set(auth(editor)).expect(200);
    await get(m).expect(404);
    expect(await db.auditLog.count({ where: { entity_type: 'TRAINING_MODULE', entity_id: m.id } })).toBe(4);
    await db.businessOrganization.update({ where: { id: second.organization_id }, data: { is_active: false } });
    await get(other, second.token).expect(403);
  });
});
