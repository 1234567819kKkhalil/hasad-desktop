import { bootApp, type TestApp } from './helpers/app.js';

describe('Auth', () => {
  let t: TestApp;
  beforeAll(async () => { t = await bootApp(); });
  afterAll(async () => { await t.close(); });

  it('first start creates the admin account, and it can log in', async () => {
    const me = await t.admin.get('/auth/me').expect(200);
    expect(me.body).toMatchObject({ username: 'admin', isAdmin: true });
  });

  it('wrong password is refused with a clear message', async () => {
    const r = await t.http.post('/api/v1/auth/login').send({ username: 'admin', password: 'wrong-password' });
    expect(r.status).toBe(401);
    expect(r.body.message).toBeTruthy();
  });

  it('every API needs a login', async () => {
    await t.http.get('/api/v1/martyrs').expect(401);
    await t.http.get('/api/v1/martyrs').set('Authorization', 'Bearer not-a-token').expect(401);
  });

  it('refresh gives a new working token', async () => {
    const r = await t.admin.post('/auth/refresh').expect(201);
    await t.http.get('/api/v1/auth/me').set('Authorization', `Bearer ${r.body.accessToken}`).expect(200);
  });

  it('change password checks the current password and the new length', async () => {
    await t.admin.post('/auth/change-password').send({ currentPassword: 'nope', newPassword: 'NewPass@123' }).expect(400);
    await t.admin.post('/auth/change-password').send({ currentPassword: 'Admin@12345', newPassword: 'short' }).expect(400);
  });

  it('errors come back in Arabic by default and English on request', async () => {
    const ar = await t.http.post('/api/v1/auth/login').send({ username: 'admin', password: 'x' });
    const en = await t.http.post('/api/v1/auth/login').set('Accept-Language', 'en').send({ username: 'admin', password: 'x' });
    expect(ar.body.message).toMatch(/[؀-ۿ]/);
    expect(en.body.message).not.toMatch(/[؀-ۿ]/);
  });
});
