'use strict';

const sharp = require('sharp');
const fs = require('node:fs');
const request = require('supertest');
const api = request(require('../../src/app'));
const recognition = require('../../src/modules/search/image.recognition');
const { extract } = require('../../src/modules/search/image.search');
const db = require('../../src/config/database');
const route = '/api/v1/search/image';
const upload = (buffer, name = 'qa.png') => api.post(route).attach('file', buffer, name);
const qa = /^postgresql:\/\/[^/]+@127\.0\.0\.1:\d+\/camso_p2_test\?schema=(?:ocrqa\w*|employee\w+)$/.test(process.env.DATABASE_URL || '');

// Generated QA labels only. No captured images or recognition mocks for these evaluations.
async function label(text) {
  return sharp(Buffer.from('<svg width="1240" height="200"><rect width="100%" height="100%" fill="white"/>' +
    '<text x="40" y="135" style="font-size:94px;font-family:Arial;fill:black">' + text + '</text></svg>')).png().toBuffer();
}

afterEach(() => jest.restoreAllMocks());
afterAll(() => db.$disconnect());

(qa ? describe : describe.skip)('Real local recognition against seeded catalogue', () => {
  it.each([
    ['10-16.5', 'SKS-S1-10-16.5'],
    ['CTL400-400X86X52', 'CTL400-400X86X52'],
    ['XTR770-12-16.5', 'XTR770-12-16.5'],
  ])('matches synthetic %s', async (printed, pid) => {
    const { body: { data } } = await upload(await label(printed)).expect(200);
    expect(data.extracted_terms).toContain(printed);
    expect(data.items[0].pid).toBe(pid);
    expect(data.status).toBe('MATCHED');
  });

  it('extracts brand text without assuming a product', async () => {
    const output = await recognition.recognize(await label('CAMSO'));
    expect(extract(output)).toContain('CAMSO');
  });

  it('decodes a real Code 128 label carrying a catalogue PID', async () => {
    const z = require('zxing-wasm/writer');
    z.prepareZXingModule({ overrides: {
      wasmBinary: fs.readFileSync(require.resolve('zxing-wasm/writer/zxing_writer.wasm')),
    } });
    const pid = 'MH701-460-70R24';
    const code = await z.writeBarcode(pid, { format: 'Code128', scale: 4 });
    const { body: { data } } = await upload(Buffer.from(await code.image.arrayBuffer())).expect(200);
    expect(data.extracted_terms).toContain(pid);
    expect(data.items[0]).toMatchObject({ pid, rank_tier: 1 });
  });

  it.each([['', 'NO_TEXT'], ['QA999999', 'NO_MATCH']])('provides manual fallback for "%s"', async (printed, status) => {
    const { body } = await upload(await label(printed)).expect(200);
    expect(body.data).toMatchObject({ items: [], status, manual_search: true });
  });
  it('keeps spoken and regional search wired to the same ranking', async () => {
    const { body } = await api.get('/api/v1/search').query({ q: 'ten sixteen point five', country: 'fr' }).expect(200);
    expect(body.data.items[0].pid).toBe('SKS-S1-10-16.5');
    const popular = await api.get('/api/v1/search/popular?country=FR').expect(200);
    expect(popular.body.data.some(item => item.query_text === '10-16.5')).toBe(true);
  });
});

describe('Image upload limits and errors', () => {
  it('keeps literal letter-to-letter separators from labels and barcode payloads', () => {
    const pid = 'SKS-S1-10-16.5';
    expect(extract({ text: pid, codes: [] })[0]).toBe(pid);
    expect(extract({ text: '', codes: [pid] })[0]).toBe(pid);
  });
  it('applies the API rate limit even when query text ends in a probe path', async () => {
    const response = await api.post(route + '?q=/ready').expect(415);
    expect(response.headers['ratelimit-limit']).toBeDefined();
    expect((await api.get('/api/v1/health').expect(200)).headers['ratelimit-limit']).toBeUndefined();
  });
  it('rejects missing files, extra fields and multiple images', async () => {
    await api.post(route).send({}).expect(415);
    await api.post(route).field('file', 'not bytes').expect(400);
    await upload(await label('QA')).attach('file', await label('QA'), 'extra.png').expect(400);
  });
  it('rejects MIME mismatch and malformed images', async () => {
    await upload(Buffer.from('<svg/>')).expect(415);
    await upload(await label('QA'), 'qa.jpg').expect(415);
    await upload(Buffer.from('89504e470d0a1a0a1234', 'hex')).expect(422);
  });
  it('blocks over 5 MiB and excessive dimensions', async () => {
    await upload(Buffer.alloc(5 * 1024 * 1024 + 1)).expect(413);
    const wide = await sharp({ create: { width: 6001, height: 1, channels: 3, background: 'white' } }).png().toBuffer();
    await upload(wide).expect(422);
    const large = await sharp({ create: { width: 4001, height: 3000, channels: 3, background: 'white' } }).png().toBuffer();
    await upload(large).expect(422);
  });
  it('bounds the whole multipart stream without a declared length', async () => {
    const stream = api.post(route).set('Content-Type', 'multipart/form-data; boundary=test');
    stream.write(Buffer.alloc(5 * 1024 * 1024 + 16385, 32));
    const res = await stream.expect(413);
    expect(res.body.manual_search).toBe(true);
    await api.post(route).expect(415);
  });
  it('cancels a disconnected recognition job and waits for worker exit', async () => {
    const controller = new AbortController();
    const job = recognition.recognize(await label('QA'), 10000, controller.signal);
    controller.abort();
    await expect(job).rejects.toMatchObject({ code: 'ABORTED' });
  });
  it('kills a worker that exceeds its deadline and reports engine errors safely', async () => {
    const bytes = await label('QA');
    await expect(recognition.recognize(bytes, 1)).rejects.toMatchObject({ code: 'TIMEOUT' });
    jest.spyOn(recognition, 'recognize').mockRejectedValueOnce(new Error('internal'))
      .mockRejectedValueOnce({ code: 'TIMEOUT' });
    const response = await upload(bytes).expect(503);
    expect(response.body.manual_search).toBe(true);
    expect(response.text).not.toContain('internal');
    await upload(bytes).expect(504);
  });
  it('rejects overlapping work instead of growing a queue', async () => {
    const bytes = await label('QA');
    let release, notify;
    const started = new Promise(resolve => { notify = resolve; });
    jest.spyOn(recognition, 'recognize').mockImplementationOnce(() => new Promise(resolve => {
      release = resolve;
      notify();
    }));
    const first = upload(bytes).then(res => res.status);
    await started;
    try { await upload(bytes).expect(429); }
    finally { release({ text: '', codes: [] }); }
    expect(await first).toBe(200);
  });
});
