import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import ExcelJS from 'exceljs';
import puppeteer, { type Browser } from 'puppeteer-core';
import { existsSync } from 'node:fs';
import {
  AlignmentType, BorderStyle, Document, Footer, Packer, PageOrientation, Paragraph, ShadingType, Table, TableCell, TableRow,
  TextRun, WidthType,
} from 'docx';
import { currentUser } from '../../common/request-context.js';

/** doc = Word بصيغة docx الحديثة */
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

/** محتوى التقرير بشكل منظّم: بيتحوّل لـ HTML (للـ PDF) ولـ Word (docx) من نفس المصدر */
export type ReportBlock =
  | { type: 'h2'; text: string }
  | { type: 'fields'; items: [string, unknown][] }
  | { type: 'table'; headers: string[]; rows: unknown[][]; signatureCol?: number }
  | { type: 'text'; text: string };

export interface Report {
  title: string;
  subtitle?: string;
  blocks: ReportBlock[];
  landscape?: boolean;
}

export const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
export const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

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

const str = (v: unknown) => (v === null || v === undefined || v === '' ? '—' : String(v));

/** خدمة مشتركة لتوليد ملفات Excel (xlsx) و PDF و Word (docx) بالعربي والإنجليزي */
@Injectable()
export class ExportService implements OnModuleDestroy {
  private readonly logger = new Logger(ExportService.name);
  private browser: Promise<Browser> | null = null;

  async onModuleDestroy(): Promise<void> {
    if (this.browser) await (await this.browser).close().catch(() => undefined);
  }

  /** سطر "أصدره": رمز الموظف واسمه ووقت الإصدار، بينطبع على كل ملف */
  issuerLine(lang: Lang): string {
    const u = currentUser();
    const when = new Date().toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-GB');
    if (!u) return `${lang === 'ar' ? 'تاريخ الإصدار' : 'Issued'}: ${when}`;
    const who = [u.code, u.fullName].filter(Boolean).join(' - ');
    return lang === 'ar' ? `أصدره: ${who} · ${when}` : `Issued by: ${who} · ${when}`;
  }

  /** "رمز الموظف: R100" للموظف اللي عم يصدّر (فاضي إذا ما إله رمز) */
  employeeTag(lang: Lang): string {
    const code = currentUser()?.code;
    if (!code) return '';
    return lang === 'ar' ? `رمز الموظف: ${code}` : `Employee code: ${code}`;
  }

  private baseName(title: string) {
    return `${title.replace(/[\\/:*?"<>|]/g, '-')}-${new Date().toISOString().slice(0, 10)}`;
  }

  /** تقرير جدول (سجل الشهداء، الأيتام، ...) */
  async table(
    format: ExportFormat,
    title: string,
    columns: ExportColumn[],
    rows: Record<string, unknown>[],
    lang: Lang = 'ar',
    subtitle?: string,
  ): Promise<ExportFile> {
    const base = this.baseName(title);
    if (format === 'xlsx') {
      return { buffer: await this.excel(title, columns, rows, lang, subtitle), mime: XLSX_MIME, filename: `${base}.xlsx` };
    }
    const count = lang === 'ar' ? 'عدد السجلات' : 'Records';
    const sigIndex = columns.findIndex((c) => c.key === 'signature');
    const report: Report = {
      title,
      subtitle: [subtitle, `${count}: ${rows.length}`].filter(Boolean).join(' · '),
      landscape: columns.length > 7,
      blocks: [{
        type: 'table',
        headers: ['#', ...columns.map((c) => c[lang])],
        rows: rows.map((r, i) => [i + 1, ...columns.map((c) => r[c.key])]),
        ...(sigIndex >= 0 ? { signatureCol: sigIndex + 1 } : {}),
      }],
    };
    return this.render(format, report, lang, base);
  }

  /** تقرير منظّم → PDF أو Word */
  async render(format: 'pdf' | 'doc', report: Report, lang: Lang, base = this.baseName(report.title)): Promise<ExportFile> {
    if (format === 'pdf') {
      return { buffer: await this.htmlToPdf(this.reportHtml(report, lang), !!report.landscape, lang), mime: 'application/pdf', filename: `${base}.pdf` };
    }
    return { buffer: await this.reportDocx(report, lang), mime: DOCX_MIME, filename: `${base}.docx` };
  }

  async excel(title: string, columns: ExportColumn[], rows: Record<string, unknown>[], lang: Lang, subtitle?: string): Promise<Buffer> {
    const wb = new ExcelJS.Workbook();
    wb.creator = 'Hasad';
    wb.created = new Date();
    const ws = wb.addWorksheet(title.slice(0, 31), {
      views: [{ rightToLeft: lang === 'ar', state: 'frozen', ySplit: 1 }],
    });
    ws.columns = columns.map((c) => ({ header: c[lang], key: c.key, width: c.width ?? 18 }));
    const header = ws.getRow(1);
    header.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F3D3E' } };
    header.height = 24;
    rows.forEach((r) => ws.addRow(r));
    ws.eachRow((row, i) => {
      if (i > 1 && i % 2 === 0) row.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF6F1E7' } };
      row.alignment = { ...row.alignment, horizontal: lang === 'ar' ? 'right' : 'left', vertical: 'middle' };
    });
    header.alignment = { vertical: 'middle', horizontal: 'center' };
    ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: columns.length } };
    // سطر الإصدار تحت الجدول
    ws.addRow([]);
    const info = ws.addRow([[subtitle, this.issuerLine(lang)].filter(Boolean).join(' · ')]);
    info.font = { italic: true, color: { argb: 'FF6B7575' } };
    return Buffer.from(await wb.xlsx.writeBuffer());
  }

  // ───────────── HTML (PDF) ─────────────

  wrapHtml(body: string, lang: Lang, title: string): string {
    const dir = lang === 'ar' ? 'rtl' : 'ltr';
    return `<!doctype html><html lang="${lang}" dir="${dir}"><head><meta charset="utf-8"><title>${esc(title)}</title>
<style>
  @page { margin: 14mm 10mm 18mm; }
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
  .sign { height: 34px; min-width: 90px; }
  .emp { margin-top: 4px; font-size: 12px; font-weight: 700; color: #0f3d3e; border: 1px solid #b8935a; border-radius: 4px; padding: 2px 8px; text-align: center; }
  .issuer { margin-top: 18px; padding-top: 6px; border-top: 1px solid #d9d3c7; color:#6b7575; font-size: 10px; }
</style></head><body>${body}<div class="issuer">${esc(this.issuerLine(lang))}</div></body></html>`;
  }

  reportHtml(r: Report, lang: Lang): string {
    const blocks = r.blocks
      .map((b) => {
        switch (b.type) {
          case 'h2':
            return `<h2>${esc(b.text)}</h2>`;
          case 'text':
            return `<div>${esc(b.text)}</div>`;
          case 'fields':
            return `<div class="grid">${b.items.map(([k, v]) => `<div><b>${esc(k)}</b>${esc(str(v))}</div>`).join('')}</div>`;
          case 'table':
            return `<table><thead><tr>${b.headers.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${
              b.rows.length
                ? b.rows.map((row) => `<tr>${row.map((c, i) => `<td class="${i === b.signatureCol ? 'sign' : ''}">${esc(c ?? '')}</td>`).join('')}</tr>`).join('')
                : `<tr><td colspan="${b.headers.length}">—</td></tr>`
            }</tbody></table>`;
        }
      })
      .join('\n');
    const head = `<div class="brand"><div><h1>${esc(r.title)}</h1>${r.subtitle ? `<div class="muted">${esc(r.subtitle)}</div>` : ''}</div><div><div class="logo">${lang === 'ar' ? 'حصاد' : 'HASAD'}</div>${this.employeeTag(lang) ? `<div class="emp">${esc(this.employeeTag(lang))}</div>` : ''}</div></div>`;
    return this.wrapHtml(head + blocks, lang, r.title);
  }

  // ───────────── Word (docx) ─────────────

  async reportDocx(r: Report, lang: Lang): Promise<Buffer> {
    const rtl = lang === 'ar';
    const font = 'Arial';
    const align = rtl ? AlignmentType.RIGHT : AlignmentType.LEFT;
    const run = (text: unknown, opts: { bold?: boolean; size?: number; color?: string; italics?: boolean } = {}) =>
      new TextRun({ text: String(text ?? ''), font, rightToLeft: rtl, size: opts.size ?? 20, bold: opts.bold, color: opts.color, italics: opts.italics });
    const para = (children: TextRun[], extra: { spacingAfter?: number; alignment?: (typeof AlignmentType)[keyof typeof AlignmentType] } = {}) =>
      new Paragraph({ children, bidirectional: rtl, alignment: extra.alignment ?? align, spacing: { after: extra.spacingAfter ?? 80 } });
    const border = { style: BorderStyle.SINGLE, size: 4, color: 'D9D3C7' };
    const borders = { top: border, bottom: border, left: border, right: border };
    const cell = (text: unknown, header = false, shade?: string) =>
      new TableCell({
        children: [para([run(text, { bold: header, color: header ? 'FFFFFF' : undefined, size: 18 })], { spacingAfter: 0 })],
        shading: header ? { type: ShadingType.CLEAR, color: 'auto', fill: '0F3D3E' } : shade ? { type: ShadingType.CLEAR, color: 'auto', fill: shade } : undefined,
        borders,
        margins: { top: 60, bottom: 60, left: 80, right: 80 },
      });

    const children: (Paragraph | Table)[] = [
      para([run(r.title, { bold: true, size: 32, color: '0F3D3E' })], { spacingAfter: 40 }),
      ...(r.subtitle ? [para([run(r.subtitle, { size: 18, color: '6B7575' })], { spacingAfter: 200 })] : []),
    ];
    for (const b of r.blocks) {
      if (b.type === 'h2') children.push(para([run(b.text, { bold: true, size: 26, color: '0F3D3E' })], { spacingAfter: 100 }));
      else if (b.type === 'text') children.push(para([run(b.text)]));
      else if (b.type === 'fields') {
        // الحقول بجدول من عمودين (العنوان والقيمة) عشان يضل مرتب بالوورد
        children.push(new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          visuallyRightToLeft: rtl,
          rows: b.items.map(([k, v]) => new TableRow({ children: [cell(k, false, 'F4EEE3'), cell(str(v))] })),
        }));
        children.push(para([run('')]));
      } else if (b.type === 'table') {
        children.push(new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          visuallyRightToLeft: rtl,
          rows: [
            new TableRow({ tableHeader: true, children: b.headers.map((h) => cell(h, true)) }),
            ...(b.rows.length
              ? b.rows.map((row, i) => new TableRow({ children: row.map((c) => cell(c ?? '', false, i % 2 ? 'FAF6EE' : undefined)) }))
              : [new TableRow({ children: b.headers.map((_, i) => cell(i === 0 ? '—' : '')) })]),
          ],
        }));
        children.push(para([run('')]));
      }
    }

    const doc = new Document({
      creator: 'Hasad',
      title: r.title,
      sections: [{
        properties: { page: { size: { orientation: r.landscape ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT }, margin: { top: 800, bottom: 800, left: 700, right: 700 } } },
        footers: { default: new Footer({ children: [para([run(this.issuerLine(lang), { size: 16, color: '6B7575', italics: true })], { alignment: AlignmentType.CENTER })] }) },
        children,
      }],
    });
    return Buffer.from(await Packer.toBuffer(doc));
  }

  // ───────────── PDF engine ─────────────

  /** الـ PDF بينعمل بمتصفح Edge/Chrome الموجود على الجهاز (بدون إنترنت) */
  private async launchBrowser(): Promise<Browser> {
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

  async htmlToPdf(html: string, landscape = false, lang: Lang = 'ar'): Promise<Buffer> {
    const browser = await this.getBrowser();
    const page = await browser.newPage();
    try {
      await page.setContent(html, { waitUntil: 'load' });
      // رمز الموظف ورقم الصفحة أسفل كل صفحة
      const tag = esc(this.employeeTag(lang));
      const pageWord = lang === 'ar' ? 'صفحة' : 'Page';
      const footerTemplate = `<div dir="${lang === 'ar' ? 'rtl' : 'ltr'}" style="width:100%;font-family:'Segoe UI',Tahoma,Arial;font-size:9px;color:#444;padding:0 10mm;display:flex;justify-content:space-between;">
        <span style="font-weight:700">${tag}</span><span>${pageWord} <span class="pageNumber"></span> / <span class="totalPages"></span></span></div>`;
      const pdf = await page.pdf({
        format: 'A4',
        landscape,
        printBackground: true,
        displayHeaderFooter: true,
        headerTemplate: '<span></span>',
        footerTemplate,
        margin: { top: '14mm', bottom: '18mm', left: '10mm', right: '10mm' },
      });
      return Buffer.from(pdf);
    } finally {
      await page.close().catch(() => undefined);
    }
  }
}
