import { bootApp, martyrBody, type Client, type TestApp } from './helpers/app.js';

describe('Employees and permissions', () => {
  let t: TestApp;
  let emp: Client;
  let empId: string;
  beforeAll(async () => {
    t = await bootApp();
    const tpl = await t.admin.get('/users/templates').expect(200);
    const r = await t.admin.post('/users').send({
      username: 'emp1', fullName: 'موظف إدخال', code: 'R100', password: 'Emp@123456',
      permissions: tpl.body.dataEntry,
    });
    expect(r.status).toBe(201);
    empId = r.body.id;
    emp = await t.login('emp1', 'Emp@123456');
  });
  afterAll(async () => { await t.close(); });

  it('employee code must be unique', async () => {
    expect((await t.admin.get('/users/check-code/r100').expect(200)).body).toMatchObject({ taken: true, owner: 'موظف إدخال' });
    expect((await t.admin.get('/users/check-code/R999').expect(200)).body.taken).toBe(false);
    const dup = await t.admin.post('/users').send({ username: 'emp2', fullName: 'موظف ثاني', code: 'r100', password: 'Emp@123456' });
    expect(dup.status).toBe(409);
  });

  it('bad input is rejected (validation)', async () => {
    await t.admin.post('/users').send({ username: 'x', fullName: 'a', password: '1' }).expect(400);
    await t.admin.post('/users').send({ username: 'ok_user', fullName: 'اسم', password: 'Emp@123456', code: 'R 1!' }).expect(400);
  });

  it('data-entry employee can add families but not delete or manage users', async () => {
    const m = await emp.post('/martyrs').send(martyrBody()).expect(201);
    expect(m.body.enteredBy).toBe('R100');
    await emp.delete(`/martyrs/${m.body.id}`).expect(403);
    await emp.get('/users').expect(403);
    await emp.get('/backups').expect(403);
    await emp.get('/audit').expect(403);
  });

  it('Excel and PDF export are separate permissions', async () => {
    await emp.get('/martyrs/export?format=xlsx').expect(403);
    await t.admin.patch(`/users/${empId}`).send({ permissions: { martyrs: ['view', 'excel'] } }).expect(200);
    const again = await t.login('emp1', 'Emp@123456');
    await again.get('/martyrs/export?format=xlsx').expect(200);
    await again.get('/martyrs/export?format=pdf').expect(403);
  });

  it('employee can export a USB package with sync view, but not import', async () => {
    await t.admin.patch(`/users/${empId}`).send({ permissions: { sync: ['view'] } }).expect(200);
    const e = await t.login('emp1', 'Emp@123456');
    await e.get('/sync/status').expect(200);
    await e.post('/sync/import').attach('file', Buffer.from('x'), 'x.hsy').expect(403);
  });

  it('deactivated employee cannot log in; deleting is soft and restorable', async () => {
    await t.admin.patch(`/users/${empId}`).send({ isActive: false }).expect(200);
    await t.http.post('/api/v1/auth/login').send({ username: 'emp1', password: 'Emp@123456' }).expect(401);
    await t.admin.patch(`/users/${empId}`).send({ isActive: true }).expect(200);
    await t.admin.delete(`/users/${empId}`).expect(200);
    await t.admin.post(`/users/${empId}/restore`).expect(201);
  });
});
