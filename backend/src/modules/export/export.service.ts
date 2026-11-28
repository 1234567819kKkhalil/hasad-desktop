import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import ExcelJS from 'exceljs';
import puppeteer, { type Browser } from 'puppeteer-core';
import { existsSync } from 'node:fs';

export type ExportFormat = 'xlsx' | 'pdf' | 'doc';
export type Lang = 'ar' | 'en';

export interface ExportColumn {
  key: string;
  ar: string;
  en: string;
  width?: number;
}

export interface ExportFile {
  buffer: Buffer;
  mime: string;
  filename: string;
}

const BROWSER_CANDIDATES = [
  process.env.BROWSER_PATH,
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  '/usr/bin/chromium',
  '/usr/bin/google-chrome',
].filter(Boolean) as string[];

export function esc(v: unknown): string {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** خدمة مشتركة لتوليد ملفات Excel و PDF و Word بالعربي والإنجليزي */
@Injectable()
export class ExportService implements OnModuleDestroy {
  private readonly logger = new Logger(ExportService.name);
  private browser: Promise<Browser> | null = null;

  async onModuleDestroy(): Promise<void> {
    if (this.browser) await (await this.browser).close().catch(() => undefined);
  }

  async table(
    format: ExportFormat,
    title: string,
    columns: ExportColumn[],
    rows: Record<string, unknown>[],
    lang: Lang = 'ar',
    subtitle?: string,
  ): Promise<ExportFile> {
    const base = `${title.replace(/[\\/:*?"<>|]/g, '-')}-${new Date().toISOString().slice(0, 10)}`;
    if (format === 'xlsx') {
      return { buffer: await this.excel(title, columns, rows, lang), mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', filename: `${base}.xlsx` };
    }
    const html = this.tableHtml(title, columns, rows, lang, subtitle);
    if (format === 'pdf') {
      return { buffer: await this.htmlToPdf(html, columns.length > 7), mime: 'application/pdf', filename: `${base}.pdf` };
    }
    return { buffer: this.htmlToWord(html), mime: 'application/msword', filename: `${base}.doc` };
  }

  async excel(title: string, columns: ExportColumn[], rows: Record<string, unknown>[], lang: Lang): Promise<Buffer> {
    const wb = new ExcelJS.Workbook();
    wb.creator = 'Hasad';
    const ws = wb.addWorksheet(title.slice(0, 31), {
      views: [{ rightToLeft: lang === 'ar', state: 'frozen', ySplit: 1 }],
    });
    ws.columns = columns.map((c) => ({ header: c[lang], key: c.key, width: c.width ?? 18 }));
    const header = ws.getRow(1);
    header.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F3D3E' } };
    header.alignment = { vertical: 'middle', horizontal: 'center' };
    header.height = 24;
    rows.forEach((r) => ws.addRow(r));
    ws.eachRow((row, i) => {
      if (i > 1 && i % 2 === 0)
        row.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF6F1E7' } };
      row.alignment = { ...row.alignment, horizontal: lang === 'ar' ? 'right' : 'left', vertical: 'middle' };
    });
    header.alignment = { vertical: 'middle', horizontal: 'center' };
    return Buffer.from(await wb.xlsx.writeBuffer());
  }

  wrapHtml(body: string, lang: Lang, title: string): string {
    const dir = lang === 'ar' ? 'rtl' : 'ltr';
    return `<!doctype html><html lang="${lang}" dir="${dir}"><head><meta charset="utf-8"><title>${esc(title)}</title>
<style>
  @page { margin: 14mm 10mm; }
  body { font-family: 'Segoe UI', Tahoma, Arial, sans-serif; color: #1f2a2a; font-size: 12px; direction: ${dir}; }
  .brand { display:flex; justify-content:space-between; align-items:center; border-bottom: 3px solid #b8935a; padding-bottom: 8px; margin-bottom: 14px; }
  .brand h1 { margin:0; font-size: 20px; color:#0f3d3e; }
  .brand .logo { font-size: 22px; font-weight: 800; color: #b8935a; letter-spacing: 1px; }
  .muted { color:#6b7575; font-size: 11px; }
  table { width:100%; border-collapse: collapse; margin: 8px 0 16px; }
  th { background:#0f3d3e; color:#fff; padding:7px 6px; font-weight:600; border:1px solid #0f3d3e; }
  td { padding:6px; border:1px solid #d9d3c7; vertical-align: top; }
  tr:nth-child(even) td { background:#faf6ee; }
  h2 { color:#0f3d3e; font-size:15px; border-${lang === 'ar' ? 'right' : 'left'}: 4px solid #b8935a; padding-${lang === 'ar' ? 'right' : 'left'}: 8px; margin: 18px 0 6px; }
  .grid { display:grid; grid-template-columns: repeat(3, 1fr); gap: 6px 16px; }
  .grid div b { color:#0f3d3e; display:block; font-size: 10px; font-weight: 600; }
  .sign { height: 34px; }
</style></head><body>${body}</body></html>`;
  }

  tableHtml(title: string, columns: ExportColumn[], rows: Record<string, unknown>[], lang: Lang, subtitle?: string): string {
    const printed = lang === 'ar' ? 'تاريخ الطباعة' : 'Printed';
    const total = lang === 'ar' ? 'عدد السجلات' : 'Records';
    const body = `
      <div class="brand"><div><h1>${esc(title)}</h1><div class="muted">${subtitle ? esc(subtitle) + ' · ' : ''}${printed}: ${new Date().toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-GB')} · ${total}: ${rows.length}</div></div><div class="logo">${lang === 'ar' ? 'حصاد' : 'HASAD'}</div></div>
      <table><thead><tr><th>#</th>${columns.map((c) => `<th>${esc(c[lang])}</th>`).join('')}</tr></thead>
      <tbody>${rows.map((r, i) => `<tr><td>${i + 1}</td>${columns.map((c) => `<td class="${c.key === 'signature' ? 'sign' : ''}">${esc(r[c.key])}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
    return this.wrapHtml(body, lang, title);
  }

  /** على Vercel بنستخدم Chromium المخصص للسيرفرات، وعلى الجهاز متصفح Edge/Chrome الموجود */
  private async launchBrowser(): Promise<Browser> {
    if (process.env.VERCEL) {
      const chromium = (await import('@sparticuz/chromium' as string)).default;
      return puppeteer.launch({ executablePath: await chromium.executablePath(), args: chromium.args, headless: true });
    }
    const executablePath = BROWSER_CANDIDATES.find((p) => existsSync(p));
    if (!executablePath) throw new Error('No Chromium/Edge browser found for PDF export (set BROWSER_PATH)');
    return puppeteer.launch({ executablePath, headless: true, args: ['--no-sandbox', '--disable-gpu'] });
  }

  private getBrowser(): Promise<Browser> {
    if (!this.browser) {
      this.browser = this.launchBrowser().catch((e) => {
          this.browser = null;
          throw e;
        });
    }
    return this.browser;
  }

  async htmlToPdf(html: string, landscape = false): Promise<Buffer> {
    const browser = await this.getBrowser();
    const page = await browser.newPage();
    try {
      await page.setContent(html, { waitUntil: 'load' });
      const pdf = await page.pdf({ format: 'A4', landscape, printBackground: true });
      return Buffer.from(pdf);
    } finally {
      await page.close().catch(() => undefined);
    }
  }

  /** Word يفتح HTML المحفوظ بصيغة .doc ويحافظ على الاتجاه والجداول */
  htmlToWord(html: string): Buffer {
    const doc = html.replace(
      '<html',
      '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"',
    );
    return Buffer.from('\ufeff' + doc, 'utf8');
  }
}
