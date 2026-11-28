/**
 * توحيد النص العربي للبحث: إزالة التشكيل والتطويل، وتوحيد الهمزات والتاء المربوطة والألف المقصورة.
 */
export function normalizeArabic(input: string | null | undefined): string {
  if (!input) return '';
  return input
    .replace(/[ً-ٰٟـ]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/** يبني شرط بحث بالاسم الموحّد أو رقم الهوية */
export function nameOrIdFilter(
  q: string | undefined,
  idField = 'nationalId',
): Record<string, unknown> | undefined {
  if (!q || !q.trim()) return undefined;
  const term = q.trim();
  const norm = normalizeArabic(term);
  const or: Record<string, unknown>[] = [
    { nameNorm: { contains: norm } },
  ];
  if (/^\d+$/.test(term)) or.push({ [idField]: { startsWith: term } });
  return { OR: or };
}
