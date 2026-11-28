import type { Lang } from '../../modules/export/export.service.js';

const L = {
  classification: {
    NEEDY: { ar: 'محتاج', en: 'Needy' },
    MEDIUM: { ar: 'وسط', en: 'Medium' },
    GOOD: { ar: 'جيد', en: 'Good' },
    EXCELLENT: { ar: 'ممتاز', en: 'Excellent' },
  },
  marital: {
    SINGLE: { ar: 'أعزب', en: 'Single' },
    MARRIED: { ar: 'متزوج', en: 'Married' },
    DIVORCED: { ar: 'مطلق', en: 'Divorced' },
    WIDOWER: { ar: 'أرمل', en: 'Widower' },
  },
  gender: {
    MALE: { ar: 'ذكر', en: 'Male' },
    FEMALE: { ar: 'أنثى', en: 'Female' },
  },
  relation: {
    WIFE: { ar: 'زوجة', en: 'Wife' },
    SON: { ar: 'ابن', en: 'Son' },
    DAUGHTER: { ar: 'ابنة', en: 'Daughter' },
    GUARDIAN: { ar: 'وكيل', en: 'Guardian' },
    FAMILY: { ar: 'الأسرة', en: 'Family' },
  },
  doc: {
    DEATH_CERT: { ar: 'شهادة الوفاة', en: 'Death certificate' },
    MARTYR_ID: { ar: 'هوية الشهيد', en: 'Martyr ID' },
    GUARDIAN_ID: { ar: 'هوية الوكيل', en: 'Guardian ID' },
    BIRTH_CERT: { ar: 'شهادة ميلاد', en: 'Birth certificate' },
    WIFE_ID: { ar: 'هوية الزوجة', en: 'Wife ID' },
    OTHER: { ar: 'مستند آخر', en: 'Other document' },
  },
  yesNo: {
    true: { ar: 'نعم', en: 'Yes' },
    false: { ar: 'لا', en: 'No' },
  },
} as const;

export type LabelGroup = keyof typeof L;

export function label(group: LabelGroup, key: string | boolean | null | undefined, lang: Lang): string {
  if (key === null || key === undefined) return '';
  const g = L[group] as Record<string, { ar: string; en: string }>;
  return g[String(key)]?.[lang] ?? String(key);
}
