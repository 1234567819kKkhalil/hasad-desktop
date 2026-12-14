import { bootApp, martyrBody, type TestApp } from './helpers/app.js';

const binary = (res: NodeJS.ReadableStream, cb: (e: Error | null, b: Buffer) => void) => {
  const chunks: Buffer[] = [];
  res.on('data', (c: Buffer) => chunks.push(c));
  res.on('end', () => cb(null, Buffer.concat(chunks)));
};

describe('Backups', () => {
  let t: TestApp;
  beforeAll(async () => { t = await bootApp(); });
  afterAll(async () => { await t.close(); });

  it('manual backup → download → restore brings the data back', async () => {
    const m = await t.admin.post('/martyrs').send(martyrBody({ fullName: 'ملف قبل النسخة' })).expect(201);
    const b = await t.admin.post('/backups').expect(201);
    expect(b.body.success ?? true).toBe(true);
    const list = await t.admin.get('/backups').expect(200);
    expect(list.body.health.ok).toBe(true);
    const rec = list.body.items.find((x: { success: boolean }) => x.success);
    expect(rec).toBeTruthy();
    const file = await t.admin.get(`/backups/${rec.id}/download`).buffer(true).parse(binary as never).expect(200);
    const buf = file.body as Buffer;
    expect(buf.subarray(0, 4).toString()).toBe('HSD1');

    // بعد النسخة: نحذف الملف، والاسترجاع لازم يرجّعه
    await t.admin.delete(`/martyrs/${m.body.id}`).expect(200);
    await t.admin.post('/backups/restore-upload').attach('file', buf, 'backup.hsd').expect(201);
    const after = await t.admin.get(`/martyrs/${m.body.id}`).expect(200);
    expect(after.body.deletedAt).toBeNull();
  });

  it('refuses a file that is not a Hasad backup', async () => {
    await t.admin.post('/backups/restore-upload').attach('file', Buffer.from('garbage'), 'x.hsd').expect(400);
  });
});
