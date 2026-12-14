import { asUpdate, bootApp, martyrBody, nid, type TestApp } from './helpers/app.js';

// صورة PNG صغيرة حقيقية (1×1)
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');

describe('Martyr family files', () => {
  let t: TestApp;
  beforeAll(async () => { t = await bootApp(); });
  afterAll(async () => { await t.close(); });

  it('creates a full family file with wives and children', async () => {
    const body = martyrBody();
    const r = await t.admin.post('/martyrs').send(body).expect(201);
    expect(r.body.fileNumber).toBeGreaterThan(0);
    const f = await t.admin.get(`/martyrs/${r.body.id}`).expect(200);
    expect(f.body.fullName).toBe(body.fullName);
    expect(f.body.wives).toHaveLength(1);
    expect(f.body.children).toHaveLength(2);
  });

  it('file numbers keep increasing', async () => {
    const a = await t.admin.post('/martyrs').send(martyrBody()).expect(201);
    const b = await t.admin.post('/martyrs').send(martyrBody()).expect(201);
    expect(b.body.fileNumber).toBeGreaterThan(a.body.fileNumber);
  });

  it('rejects invalid data', async () => {
    await t.admin.post('/martyrs').send(martyrBody({ nationalId: '123' })).expect(400);
    await t.admin.post('/martyrs').send(martyrBody({ classification: 'RICH' })).expect(400);
    await t.admin.post('/martyrs').send(martyrBody({ fullName: '' })).expect(400);
    await t.admin.post('/martyrs').send(martyrBody({ unknownField: 'x' })).expect(201); // الحقول الغريبة بتنشال
  });

  it('the same national ID cannot be registered twice', async () => {
    const id = nid();
    await t.admin.post('/martyrs').send(martyrBody({ nationalId: id })).expect(201);
    const dup = await t.admin.post('/martyrs').send(martyrBody({ nationalId: id }));
    expect(dup.status).toBe(409);
    const check = await t.admin.get(`/martyrs/check-id/${id}`).expect(200);
    expect(check.body.martyr).toMatchObject({ deleted: false });
    const free = await t.admin.get(`/martyrs/check-id/${nid()}`).expect(200);
    expect(free.body.martyr).toBeNull();
  });

  it('updates a file; an older edit from another device never overwrites a newer one', async () => {
    const r = await t.admin.post('/martyrs').send(martyrBody()).expect(201);
    const f = (await t.admin.get(`/martyrs/${r.body.id}`)).body;
    await t.admin.put(`/martyrs/${f.id}`).send(asUpdate(f, { notes: 'تعديل أول' })).expect(200);
    const after = (await t.admin.get(`/martyrs/${f.id}`)).body;
    expect(after.notes).toBe('تعديل أول');
    // نفس النسخة القديمة مرة ثانية (جهاز ما شاف التعديل)
    const stale = await t.admin.put(`/martyrs/${f.id}`).send(asUpdate(f, { notes: 'تعديل قديم' })).expect(200);
    expect(stale.body.conflict).toBe(true);
    expect((await t.admin.get(`/martyrs/${f.id}`)).body.notes).toBe('تعديل أول');
  });

  it('search works with different Arabic spellings and by ID', async () => {
    const id = nid();
    await t.admin.post('/martyrs').send(martyrBody({ fullName: 'إسماعيل مصطفى حمزة', nationalId: id })).expect(201);
    const byName = await t.admin.get('/martyrs?q=' + encodeURIComponent('اسماعيل مصطفي')).expect(200);
    expect(byName.body.items.some((m: { nationalId: string }) => m.nationalId === id)).toBe(true);
    const byId = await t.admin.get(`/martyrs?q=${id.slice(0, 6)}`).expect(200);
    expect(byId.body.items.some((m: { nationalId: string }) => m.nationalId === id)).toBe(true);
  });

  it('filters by classification', async () => {
    await t.admin.post('/martyrs').send(martyrBody({ classification: 'EXCELLENT' })).expect(201);
    const r = await t.admin.get('/martyrs?classification=EXCELLENT&pageSize=100').expect(200);
    expect(r.body.total).toBeGreaterThan(0);
    expect(r.body.items.every((m: { classification: string }) => m.classification === 'EXCELLENT')).toBe(true);
  });

  it('delete is soft: the file goes to deleted and can be restored', async () => {
    const r = await t.admin.post('/martyrs').send(martyrBody()).expect(201);
    await t.admin.delete(`/martyrs/${r.body.id}`).expect(200);
    const list = await t.admin.get('/martyrs?pageSize=200').expect(200);
    expect(list.body.items.some((m: { id: string }) => m.id === r.body.id)).toBe(false);
    const deleted = await t.admin.get('/martyrs?deleted=true&pageSize=200').expect(200);
    expect(deleted.body.items.some((m: { id: string }) => m.id === r.body.id)).toBe(true);
    await t.admin.post(`/martyrs/${r.body.id}/restore`).expect(201);
    await t.admin.get(`/martyrs/${r.body.id}`).expect(200);
  });

  it('uploads a document, serves it back, and deletes it', async () => {
    const r = await t.admin.post('/martyrs').send(martyrBody()).expect(201);
    const up = await t.admin.post(`/martyrs/${r.body.id}/documents`).field('kind', 'PHOTO').attach('file', PNG, { filename: 'photo.png', contentType: 'image/png' });
    expect(up.status).toBe(201);
    const docs = await t.admin.get(`/martyrs/${r.body.id}/documents`).expect(200);
    expect(docs.body).toHaveLength(1);
    const file = await t.admin.get(`/documents/${up.body.id}/file`).expect(200);
    expect(Buffer.compare(file.body as Buffer, PNG)).toBe(0);
    await t.admin.delete(`/documents/${up.body.id}`).expect(200);
    expect((await t.admin.get(`/martyrs/${r.body.id}/documents`)).body).toHaveLength(0);
  });

  it('rejects dangerous file types', async () => {
    const r = await t.admin.post('/martyrs').send(martyrBody()).expect(201);
    const up = await t.admin.post(`/martyrs/${r.body.id}/documents`).field('kind', 'OTHER').attach('file', Buffer.from('MZ fake exe'), { filename: 'virus.exe', contentType: 'application/x-msdownload' });
    expect(up.status).toBe(400);
  });

  it('exports Excel and Word with the right file types', async () => {
    const x = await t.admin.get('/martyrs/export?format=xlsx').buffer(true).expect(200);
    expect(x.headers['content-type']).toContain('spreadsheetml');
    const d = await t.admin.get('/martyrs/export?format=doc').buffer(true).expect(200);
    expect(d.headers['content-type']).toContain('wordprocessingml');
  });

  it('family report and members list work', async () => {
    const r = await t.admin.post('/martyrs').send(martyrBody()).expect(201);
    const m = await t.admin.get(`/martyrs/${r.body.id}/members`).expect(200);
    expect(m.body.length).toBeGreaterThanOrEqual(3);
    await t.admin.get(`/martyrs/${r.body.id}/report?format=doc`).buffer(true).expect(200);
  });

  it('unknown ids give 404, not a crash', async () => {
    await t.admin.get('/martyrs/00000000-0000-4000-8000-000000000000').expect(404);
    await t.admin.get('/martyrs/not-a-uuid').expect(400);
  });
});
