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
    PHOTO: { ar: 'صورة الشهيد', en: 'Martyr photo' },
    CHILD_PHOTO: { ar: 'صورة اليتيم', en: 'Orphan photo' },
    BIOGRAPHY: { ar: 'سيرة الشهيد', en: 'Biography' },
    OTHER: { ar: 'مستند آخر', en: 'Other document' },
  },
  personStatus: {
    MARTYR: { ar: 'شهيد', en: 'Martyr' },
    PRISONER: { ar: 'أسير', en: 'Prisoner' },
    MISSING: { ar: 'مفقود', en: 'Missing' },
  },
  income: {
    UNEMPLOYED: { ar: 'عاطل', en: 'Unemployed' },
    FULL_TIME: { ar: 'مفرّغ', en: 'Full-time (mufarragh)' },
    GOVERNMENT: { ar: 'حكومي', en: 'Government' },
    PRIVATE: { ar: 'خاص', en: 'Private' },
    OTHER: { ar: 'أخرى', en: 'Other' },
  },
  housingType: {
    CONCRETE: { ar: 'باطون', en: 'Concrete' },
    ZINC: { ar: 'زينكو', en: 'Zinc' },
    TENT: { ar: 'خيمة', en: 'Tent' },
  },
  wifeStatus: {
    WIDOW: { ar: 'أرملة', en: 'Widow' },
    REMARRIED: { ar: 'تزوجت', en: 'Remarried' },
    DECEASED: { ar: 'متوفاة', en: 'Deceased' },
  },
  visitStatus: {
    PLANNED: { ar: 'مجدولة', en: 'Planned' },
    DONE: { ar: 'تمت', en: 'Done' },
    CANCELLED: { ar: 'ألغيت', en: 'Cancelled' },
  },
  housingOwnership: {
    OWNED: { ar: 'ملك', en: 'Owned' },
    RENTED: { ar: 'إيجار', en: 'Rented' },
    CAMP: { ar: 'مخيم', en: 'Camp' },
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
