// تجميع السيرفر بملف واحد لـ Vercel (بيحل مشكلة require لمكتبات ESM على Vercel)
import { build } from 'esbuild'

await build({
  entryPoints: ['dist/serverless.js'],
  outfile: 'api/server.mjs',
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  sourcemap: false,
  keepNames: true,
  banner: {
    js: "import { createRequire as __hsdCreateRequire } from 'node:module'; const require = __hsdCreateRequire(import.meta.url);",
  },
  external: [
    'bcrypt',
    'pg',
    'pg-native',
    '@prisma/*',
    'swagger-ui-dist',
    'exceljs',
    'puppeteer-core',
    '@sparticuz/chromium',
    '@nestjs/microservices',
    '@nestjs/microservices/*',
    '@nestjs/websockets',
    '@nestjs/websockets/*',
    'class-transformer/storage',
    '@fastify/*',
    'cache-manager',
  ],
  logLevel: 'warning',
})
console.log('bundled api/server.mjs')
