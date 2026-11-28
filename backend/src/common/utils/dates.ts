export function toDate(value: string | Date | null | undefined): Date | null {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function dateRange(
  from?: string,
  to?: string,
): { gte?: Date; lte?: Date } | undefined {
  const f = toDate(from);
  const t = toDate(to);
  if (!f && !t) return undefined;
  const range: { gte?: Date; lte?: Date } = {};
  if (f) range.gte = f;
  if (t) {
    const end = new Date(t);
    end.setHours(23, 59, 59, 999);
    range.lte = end;
  }
  return range;
}

export function ageInYears(birth: Date | null | undefined, at = new Date()): number | null {
  if (!birth) return null;
  let age = at.getFullYear() - birth.getFullYear();
  const m = at.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && at.getDate() < birth.getDate())) age--;
  return age;
}

export function fmtDate(d: Date | string | null | undefined): string {
  const v = toDate(d as string);
  if (!v) return '';
  return v.toISOString().slice(0, 10);
}
