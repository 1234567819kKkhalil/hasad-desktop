// تحويل شعار حصاد (SVG) إلى أيقونة PNG للتطبيق باستخدام Edge الموجود على الجهاز
import puppeteer from 'puppeteer-core'
import { readFileSync, mkdirSync } from 'node:fs'

const svg = readFileSync('../frontend/public/favicon.svg', 'utf8')
const edge = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
const browser = await puppeteer.launch({ executablePath: edge, headless: true, userDataDir: 'D:\\.tmp\\edge-icon' })
const page = await browser.newPage()
await page.setViewport({ width: 512, height: 512 })
await page.setContent(`<html><body style="margin:0;background:transparent">${svg.replace('<svg ', '<svg width="512" height="512" ')}</body></html>`)
mkdirSync('build', { recursive: true })
await page.screenshot({ path: 'build/icon.png', omitBackground: true, clip: { x: 0, y: 0, width: 512, height: 512 } })
await browser.close()
console.log('icon ok')
