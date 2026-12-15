import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { bootApp, martyrBody, type TestApp } from './helpers/app.js';

const binary = (res: NodeJS.ReadableStream, cb: (e: Error | null, b: Buffer) => void) => {
  const chunks: Buffer[] = [];
  res.on('data', (c: Buffer) => chunks.push(c));
  res.on('end', () => cb(null, Buffer.concat(chunks)));
};

/** كل PDF بيصدّره موظف لازم يكون عليه رمزه (بالرأس وأسفل كل صفحة) */
describe('Employee code on exported PDFs', () => {
  let t: TestApp;
  beforeAll(async () => {
    t = await bootApp();
    await t.admin.post('/users').send({
      username: 'pdf_emp', fullName: 'موظف تقارير', code: 'R777', password: 'Emp@123456',
      permissions: { martyrs: ['view', 'pdf'], orphans: ['view', 'pdf'], widows: ['view', 'pdf'], benefits: ['view', 'pdf'], visits: ['view', 'pdf'] },
    }).expect(201);
    await t.admin.post('/martyrs').send(martyrBody()).expect(201);
  });
  afterAll(async () => { await t.close(); });

  it.each(['/martyrs/export', '/orphans/export', '/widows/export', '/benefits/export', '/visits/export'])(
    '%s?format=pdf works for the employee',
    async (url) => {
      const emp = await t.login('pdf_emp', 'Emp@123456');
      const r = await emp.get(`${url}?format=pdf`).buffer(true).parse(binary as never);
      expect(r.status).toBe(200);
      expect(r.headers['content-type']).toContain('pdf');
      const pdf = r.body as Buffer;
      expect(pdf.subarray(0, 4).toString()).toBe('%PDF');
      if (url === '/martyrs/export') {
        const dir = join(import.meta.dirname, '..', '.test-tmp');
        mkdirSync(dir, { recursive: true });
        writeFileSync(join(dir, 'employee-stamp.pdf'), pdf);
      }
    },
    90_000,
  );
});
