import { deriveKey, openJson, sealJson } from '../src/common/utils/sealed-file.js';
import { bootApp, martyrBody, nid, uuid, type TestApp } from './helpers/app.js';

/**
 * نقل البيانات بالفلاشة: بنصدّر حزمة حقيقية، وبنعدّلها كأنها جاية من جهاز موظف ثاني،
 * وبنستوردها ونتأكد من الدمج بدون تكرار.
 */
type Pkg = { app: string; from: { code: string | null }; data: Record<string, Record<string, any>[]> };
type Summary = Record<string, { added: number; updated: number; skipped: number }>;

const open = (buf: Buffer) => openJson<Pkg>('HSY1', deriveKey('sync'), buf)!;
const seal = (p: Pkg) => sealJson('HSY1', deriveKey('sync'), p);

describe('USB data transfer (sync)', () => {
  let t: TestApp;
  let familyId: string;
  let base: Pkg;

  const exportPkg = async (mode: 'all' | 'changes') => {
    const r = await t.admin.get(`/sync/export?mode=${mode}`).buffer(true).parse((res, cb) => {
      const chunks: Buffer[] = [];
      res.on('data', (c: Buffer) => chunks.push(c));
      res.on('end', () => cb(null, Buffer.concat(chunks)));
    });
    expect(r.status).toBe(200);
    expect(r.headers['content-disposition']).toContain('.hsy');
    return r.body as Buffer;
  };
  const importPkg = (buf: Buffer) => t.admin.post('/sync/import').attach('file', buf, 'package.hsy');

  /** نسخة من عائلة كأنها مسجّلة على جهاز ثاني (أرقام جديدة) */
  const foreignFamily = (over: Record<string, unknown> = {}): Pkg => {
    const p = structuredClone(base);
    const m = p.data.martyrs.find((x) => x.id === familyId)!;
    const newId = uuid();
    const wives = p.data.wives.filter((w) => w.martyrId === familyId).map((w) => ({ ...w, id: uuid(), martyrId: newId, nationalId: nid() }));
    const children = p.data.children.filter((c) => c.martyrId === familyId).map((c) => ({ ...c, id: uuid(), martyrId: newId, motherId: null }));
    p.from = { ...p.from, code: 'R200' };
    p.data = {
      benefitTypes: [], donors: [], documents: [], benefits: [], visits: [],
      martyrs: [{ ...m, id: newId, nationalId: nid(), fullName: 'عائلة من جهاز ثاني', fileNumber: 99999, enteredBy: 'R200', ...over }],
      wives, children,
    };
    return p;
  };

  beforeAll(async () => {
    t = await bootApp();
    const r = await t.admin.post('/martyrs').send(martyrBody()).expect(201);
    familyId = r.body.id;
    base = open(await exportPkg('all'));
  });
  afterAll(async () => { await t.close(); });

  it('export produces a valid encrypted package with the family inside', () => {
    expect(base.app).toBe('hasad-sync');
    expect(base.data.martyrs.some((m) => m.id === familyId)).toBe(true);
    expect(base.data.benefitTypes.length).toBeGreaterThan(0);
  });

  it('importing our own package again adds nothing (no duplicates)', async () => {
    const before = (await t.admin.get('/martyrs?pageSize=1')).body.total;
    const r = await importPkg(seal(base)).expect(201);
    const s = r.body.summary as Summary;
    expect(s.martyrs.added).toBe(0);
    expect(s.martyrs.updated).toBe(0);
    expect((await t.admin.get('/martyrs?pageSize=1')).body.total).toBe(before);
  });

  it('a new family from an employee is added with its members and employee code', async () => {
    const p = foreignFamily();
    const r = await importPkg(seal(p)).expect(201);
    const s = r.body.summary as Summary;
    expect(s.martyrs.added).toBe(1);
    expect(s.wives.added).toBe(p.data.wives.length);
    expect(s.children.added).toBe(p.data.children.length);
    const f = (await t.admin.get(`/martyrs/${p.data.martyrs[0].id}`).expect(200)).body;
    expect(f.enteredBy).toBe('R200');
    expect(f.fileNumber).not.toBe(99999); // رقم الملف بيتولّد عند الأدمن
    // نفس الحزمة مرة ثانية: ولا اشي جديد
    const again = await importPkg(seal(p)).expect(201);
    expect((again.body.summary as Summary).martyrs.skipped).toBe(1);
    expect((again.body.summary as Summary).martyrs.added).toBe(0);
  });

  it('newer changes update the record, older ones are ignored', async () => {
    const p = foreignFamily();
    await importPkg(seal(p)).expect(201);
    const id = p.data.martyrs[0].id;

    const newer = structuredClone(p);
    newer.data.martyrs[0].notes = 'تعديل أحدث';
    newer.data.martyrs[0].updatedAt = new Date().toISOString();
    expect(((await importPkg(seal(newer)).expect(201)).body.summary as Summary).martyrs.updated).toBe(1);
    expect((await t.admin.get(`/martyrs/${id}`)).body.notes).toBe('تعديل أحدث');

    const older = structuredClone(p);
    older.data.martyrs[0].notes = 'نسخة قديمة';
    older.data.martyrs[0].updatedAt = new Date('2020-01-01').toISOString();
    expect(((await importPkg(seal(older)).expect(201)).body.summary as Summary).martyrs.skipped).toBe(1);
    expect((await t.admin.get(`/martyrs/${id}`)).body.notes).toBe('تعديل أحدث');
  });

  it('the same person registered on two devices is merged by national ID', async () => {
    const existing = (await t.admin.get(`/martyrs/${familyId}`)).body;
    const before = (await t.admin.get('/martyrs?pageSize=1')).body.total;
    const p = foreignFamily({ nationalId: existing.nationalId });
    const r = await importPkg(seal(p)).expect(201);
    expect(r.body.merged.length).toBe(1);
    expect((await t.admin.get('/martyrs?pageSize=1')).body.total).toBe(before);
  });

  it('"changes only" right after an export contains no families', async () => {
    await exportPkg('all');
    const p = open(await exportPkg('changes'));
    expect(p.data.martyrs).toHaveLength(0);
  });

  it('damaged files, other file types, and other keys are refused', async () => {
    await importPkg(Buffer.from('not a package')).expect(400);
    const good = seal(base);
    const broken = Buffer.from(good);
    broken[broken.length - 5] ^= 0xff;
    await importPkg(broken).expect(400);
    await importPkg(sealJson('HSD1', deriveKey(), base)).expect(400); // ملف نسخة احتياطية مش حزمة نقل
    await importPkg(sealJson('HSY1', deriveKey('other'), base)).expect(400);
  });

  it('status shows the history of exports and imports', async () => {
    const s = await t.admin.get('/sync/status').expect(200);
    expect(s.body.lastExportAt).toBeTruthy();
    const dirs = new Set((s.body.history as { direction: string }[]).map((h) => h.direction));
    expect(dirs.has('EXPORT') && dirs.has('IMPORT')).toBe(true);
  });
});
