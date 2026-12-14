import { bootApp, martyrBody, uuid, type TestApp } from './helpers/app.js';

describe('Benefits, visits, widows, orphans, lookups, stats', () => {
  let t: TestApp;
  let family: { id: string; wives: { id: string }[]; children: { id: string }[] };
  let typeId: string;
  let cashTypeId: string;
  beforeAll(async () => {
    t = await bootApp();
    const r = await t.admin.post('/martyrs').send(martyrBody()).expect(201);
    family = (await t.admin.get(`/martyrs/${r.body.id}`)).body;
    const types = (await t.admin.get('/lookups/benefit-types').expect(200)).body as { id: string; isCash: boolean; isOther: boolean }[];
    expect(types.length).toBeGreaterThan(0); // الأنواع الافتراضية من الترحيلات
    typeId = types.find((x) => !x.isCash && !x.isOther)!.id;
    cashTypeId = types.find((x) => x.isCash)!.id;
  });
  afterAll(async () => { await t.close(); });

  describe('lookups', () => {
    it('benefit type names are unique', async () => {
      const r = await t.admin.post('/lookups/benefit-types').send({ name: 'كسوة شتوية' }).expect(201);
      await t.admin.post('/lookups/benefit-types').send({ name: 'كسوة شتوية' }).expect(409);
      await t.admin.patch(`/lookups/benefit-types/${r.body.id}`).send({ sortOrder: 9 }).expect(200);
      await t.admin.delete(`/lookups/benefit-types/${r.body.id}`).expect(200);
    });
    it('donors CRUD', async () => {
      const d = await t.admin.post('/lookups/donors').send({ name: 'جمعية الخير', phone: '0599000000' }).expect(201);
      expect((await t.admin.get('/lookups/donors').expect(200)).body.some((x: { id: string }) => x.id === d.body.id)).toBe(true);
      await t.admin.patch(`/lookups/donors/${d.body.id}`).send({ notes: 'ملاحظة' }).expect(200);
      await t.admin.delete(`/lookups/donors/${d.body.id}`).expect(200);
    });
  });

  describe('benefits', () => {
    it('records a cash benefit for the family', async () => {
      const r = await t.admin.post('/benefits').send({
        martyrId: family.id, recipientType: 'FAMILY', benefitTypeId: cashTypeId, amount: 250, currency: 'ILS', date: '2026-12-01',
      }).expect(201);
      const one = await t.admin.get(`/benefits/${r.body.id}`).expect(200);
      expect(Number(one.body.amount)).toBe(250);
    });
    it('records an in-kind benefit for a child', async () => {
      await t.admin.post('/benefits').send({
        martyrId: family.id, recipientType: 'CHILD', recipientId: family.children[0].id, benefitTypeId: typeId, quantity: 2, date: '2026-12-02',
      }).expect(201);
    });
    it('rejects negative amounts and bad currency', async () => {
      await t.admin.post('/benefits').send({ martyrId: family.id, recipientType: 'FAMILY', benefitTypeId: cashTypeId, amount: -5, date: '2026-12-01' }).expect(400);
      await t.admin.post('/benefits').send({ martyrId: family.id, recipientType: 'FAMILY', benefitTypeId: cashTypeId, amount: 5, currency: 'XXX', date: '2026-12-01' }).expect(400);
    });
    it('bulk distribution to many families, then undo the whole batch', async () => {
      const other = await t.admin.post('/martyrs').send(martyrBody()).expect(201);
      const batchId = uuid();
      const r = await t.admin.post('/benefits/bulk').send({
        batchId, martyrIds: [family.id, other.body.id], recipientMode: 'FAMILY', benefitTypeId: typeId, quantity: 1, date: '2026-12-03',
      });
      expect([200, 201]).toContain(r.status);
      const batches = await t.admin.get('/benefits/batches').expect(200);
      expect(JSON.stringify(batches.body)).toContain(batchId);
      await t.admin.delete(`/benefits/batches/${batchId}`).expect(200);
    });
    it('list, filter, delete and restore', async () => {
      const list = await t.admin.get(`/benefits?martyrId=${family.id}`).expect(200);
      expect(list.body.total).toBeGreaterThanOrEqual(2);
      const id = list.body.items[0].id;
      await t.admin.delete(`/benefits/${id}`).expect(200);
      await t.admin.post(`/benefits/${id}/restore`).expect(201);
      const cash = await t.admin.get('/benefits?kind=cash').expect(200);
      expect(cash.body.items.every((b: { amount: unknown }) => b.amount !== null)).toBe(true);
    });
    it('exports benefits to Excel', async () => {
      await t.admin.get('/benefits/export?format=xlsx').buffer(true).expect(200);
    });
  });

  describe('visits', () => {
    it('schedules a visit, lists and deletes it', async () => {
      const v = await t.admin.post('/visits').send({ martyrId: family.id, visitDate: '2026-12-20', visitTime: '10:30', purpose: 'متابعة' }).expect(201);
      expect(v.body.enteredBy ?? null).toBeNull(); // الأدمن ما إله رمز
      const list = await t.admin.get(`/visits?martyrId=${family.id}`).expect(200);
      expect(list.body.items).toHaveLength(1);
      await t.admin.get('/visits/summary').expect(200);
      await t.admin.post('/visits').send({ martyrId: family.id, visitDate: '2026-12-20', visitTime: '25:99' }).expect(400);
      await t.admin.delete(`/visits/${v.body.id}`).expect(200);
      await t.admin.post(`/visits/${v.body.id}/restore`).expect(201);
    });
  });

  describe('widows and orphans', () => {
    it('widows list and summary include the family wife', async () => {
      const list = await t.admin.get('/widows?pageSize=200').expect(200);
      expect(list.body.items.some((w: { id: string }) => w.id === family.wives[0].id)).toBe(true);
      await t.admin.get('/widows/summary').expect(200);
      await t.admin.get(`/widows/${family.wives[0].id}`).expect(200);
    });
    it('adds a widow to an existing family', async () => {
      await t.admin.post('/widows').send({ martyrId: family.id, fullName: 'زوجة ثانية' }).expect(201);
    });
    it('orphans list and summary include the children', async () => {
      const list = await t.admin.get('/orphans?pageSize=200').expect(200);
      expect(list.body.items.some((c: { id: string }) => c.id === family.children[0].id)).toBe(true);
      await t.admin.get('/orphans/summary').expect(200);
      await t.admin.get('/orphans/families').expect(200);
      await t.admin.get(`/orphans/families/${family.id}`).expect(200);
    });
  });

  describe('dashboard', () => {
    it('stats, alerts and audit log respond', async () => {
      const s = await t.admin.get('/stats').expect(200);
      expect(s.body).toBeTypeOf('object');
      await t.admin.get('/alerts').expect(200);
      await t.admin.get('/alerts/count').expect(200);
      const audit = await t.admin.get('/audit').expect(200);
      expect(audit.body.total).toBeGreaterThan(0);
    });
  });
});
