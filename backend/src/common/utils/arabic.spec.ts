import { nameOrIdFilter, normalizeArabic } from './arabic.js';

describe('normalizeArabic', () => {
  it('unifies hamza, taa marbuta and alef maqsura', () => {
    expect(normalizeArabic('أحمد')).toBe(normalizeArabic('احمد'));
    expect(normalizeArabic('إسراء')).toBe('اسراء');
    expect(normalizeArabic('فاطمة')).toBe('فاطمه');
    expect(normalizeArabic('مصطفى')).toBe('مصطفي');
  });
  it('removes diacritics, tatweel and extra spaces', () => {
    expect(normalizeArabic('  مُحَمَّـــد   علي ')).toBe('محمد علي');
  });
  it('handles empty values', () => {
    expect(normalizeArabic(null)).toBe('');
    expect(normalizeArabic(undefined)).toBe('');
  });
});

describe('nameOrIdFilter', () => {
  it('returns nothing for blank search', () => {
    expect(nameOrIdFilter('  ')).toBeUndefined();
  });
  it('searches names by normalized text', () => {
    expect(nameOrIdFilter('أحمد')).toEqual({ OR: [{ nameNorm: { contains: 'احمد' } }] });
  });
  it('also searches ID numbers when digits are typed', () => {
    expect(nameOrIdFilter('4001')).toEqual({
      OR: [{ nameNorm: { contains: '4001' } }, { nationalId: { startsWith: '4001' } }],
    });
  });
});
