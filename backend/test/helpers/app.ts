import './test-env.js';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { randomInt, randomUUID } from 'node:crypto';

/**
 * الاختبارات بتشغّل النسخة المبنية (dist) من السيرفر، نفس اللي بيدخل بملف التثبيت.
 * (npm run test:e2e بيبني أول)
 */
export interface TestApp {
  app: INestApplication<App>;
  http: ReturnType<typeof request>;
  /** طلبات بحساب الأدمن */
  admin: Client;
  login(username: string, password: string): Promise<Client>;
  close(): Promise<void>;
}

export type Client = {
  token: string;
  get(url: string): request.Test;
  post(url: string): request.Test;
  put(url: string): request.Test;
  patch(url: string): request.Test;
  delete(url: string): request.Test;
};

const API = '/api/v1';

export async function bootApp(): Promise<TestApp> {
  const { createApp } = (await import('../../dist/app.factory.js')) as typeof import('../../src/app.factory.js');
  const app = (await createApp()) as unknown as INestApplication<App>;
  await app.init();
  const http = request(app.getHttpServer());
  const login = async (username: string, password: string): Promise<Client> => {
    const r = await http.post(`${API}/auth/login`).send({ username, password });
    if (r.status !== 201 && r.status !== 200) throw new Error(`login ${username} failed: ${r.status} ${JSON.stringify(r.body)}`);
    return client(http, r.body.accessToken as string);
  };
  const admin = await login(process.env.ADMIN_USERNAME!, process.env.ADMIN_PASSWORD!);
  return { app, http, admin, login, close: () => app.close() };
}

export function client(http: ReturnType<typeof request>, token: string): Client {
  const auth = (t: request.Test) => t.set('Authorization', `Bearer ${token}`);
  return {
    token,
    get: (u) => auth(http.get(API + u)),
    post: (u) => auth(http.post(API + u)),
    put: (u) => auth(http.put(API + u)),
    patch: (u) => auth(http.patch(API + u)),
    delete: (u) => auth(http.delete(API + u)),
  };
}

/** رقم هوية عشوائي من 9 أرقام (فريد للاختبار) */
export const nid = () => String(randomInt(100_000_000, 999_999_999));

export const uuid = () => randomUUID();

/** ملف أسرة بسيط صالح */
export function martyrBody(over: Record<string, unknown> = {}) {
  return {
    fullName: 'محمد أحمد سالم',
    nationalId: nid(),
    maritalStatus: 'MARRIED',
    classification: 'NEEDY',
    martyrdomDate: '2024-01-15',
    address: 'غزة - الرمال',
    guardianName: 'أحمد سالم',
    guardianPhone: '0599123456',
    wives: [{ id: uuid(), fullName: 'فاطمة علي', nationalId: nid(), status: 'WIDOW' }],
    children: [
      { id: uuid(), fullName: 'سالم محمد', gender: 'MALE', birthDate: '2015-03-01' },
      { id: uuid(), fullName: 'مريم محمد', gender: 'FEMALE', birthDate: '2018-07-20' },
    ],
    ...over,
  };
}

/** الحقل اللي بيحتاجه الـ API لما نبعث الملف مرة ثانية (تعديل) */
export function asUpdate(file: Record<string, any>, over: Record<string, unknown> = {}) {
  const pick = (o: Record<string, any>, keys: string[]) =>
    Object.fromEntries(keys.filter((k) => o[k] !== null && o[k] !== undefined).map((k) => [k, o[k]]));
  const d = (v?: string | null) => (v ? v.slice(0, 10) : undefined);
  return {
    ...pick(file, ['id', 'fullName', 'nationalId', 'maritalStatus', 'classification', 'address', 'notes', 'guardianName', 'guardianPhone', 'personStatus']),
    birthDate: d(file.birthDate),
    martyrdomDate: d(file.martyrdomDate),
    clientUpdatedAt: file.updatedAt,
    wives: file.wives.map((w: any) => ({ ...pick(w, ['id', 'fullName', 'nationalId', 'status']) })),
    children: file.children.map((c: any) => ({ ...pick(c, ['id', 'fullName', 'gender', 'motherId']), birthDate: d(c.birthDate) })),
    ...over,
  };
}
