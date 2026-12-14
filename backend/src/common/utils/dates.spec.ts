import { ageInYears, dateRange, fmtDate, toDate } from './dates.js';

describe('dates', () => {
  it('toDate rejects invalid input', () => {
    expect(toDate('not a date')).toBeNull();
    expect(toDate(null)).toBeNull();
    expect(toDate('2024-05-01')?.toISOString().slice(0, 10)).toBe('2024-05-01');
  });
  it('dateRange includes the whole "to" day', () => {
    const r = dateRange('2024-01-01', '2024-01-31')!;
    expect(r.gte).toBeInstanceOf(Date);
    expect(r.lte!.getHours()).toBe(23);
    expect(dateRange()).toBeUndefined();
  });
  it('ageInYears counts birthdays correctly', () => {
    const at = new Date(2025, 5, 15);
    expect(ageInYears(new Date(2007, 5, 15), at)).toBe(18);
    expect(ageInYears(new Date(2007, 5, 16), at)).toBe(17);
    expect(ageInYears(null, at)).toBeNull();
  });
  it('fmtDate gives YYYY-MM-DD', () => {
    expect(fmtDate(new Date('2024-03-09T10:00:00Z'))).toBe('2024-03-09');
    expect(fmtDate(null)).toBe('');
  });
});
