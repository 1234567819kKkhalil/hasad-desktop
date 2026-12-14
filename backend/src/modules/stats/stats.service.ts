import { Injectable } from '@nestjs/common';
import { StatsRepository, type Range } from './stats.repository.js';
import { toDate } from '../../common/utils/dates.js';

export type Period = 'today' | 'week' | 'month' | 'year' | 'all' | 'custom';

@Injectable()
export class StatsService {
  constructor(private readonly repo: StatsRepository) {}

  range(period: Period = 'month', from?: string, to?: string): Range {
    const now = new Date();
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    switch (period) {
      case 'today':
        return { from: start };
      case 'week':
        start.setDate(start.getDate() - 6);
        return { from: start };
      case 'month':
        start.setDate(start.getDate() - 29);
        return { from: start };
      case 'year':
        start.setFullYear(start.getFullYear() - 1);
        return { from: start };
      case 'custom': {
        const t = toDate(to);
        if (t) t.setHours(23, 59, 59, 999);
        return { from: toDate(from) ?? undefined, to: t ?? undefined };
      }
      default:
        return {};
    }
  }

  private unit(r: Range): 'day' | 'week' | 'month' {
    if (!r.from) return 'month';
    const days = ((r.to ?? new Date()).getTime() - r.from.getTime()) / 86_400_000;
    return days <= 45 ? 'day' : days <= 200 ? 'week' : 'month';
  }

  staleFamilies(days: number, limit = 50) {
    return this.repo.familiesWithoutBenefit(days, limit);
  }

  async dashboard(period: Period, from?: string, to?: string, staleDays = 90) {
    const r = this.range(period, from, to);
    const unit = this.unit(r);
    const [totals, cash, martyrsTrend, benefitsTrend, byType, byDonor, byClassification, orphansByAge, stale, counts] =
      await Promise.all([
        this.repo.totals(r),
        this.repo.cashByCurrency(r),
        this.repo.martyrsOverTime(r, unit),
        this.repo.benefitsOverTime(r, unit),
        this.repo.benefitsByType(r),
        this.repo.benefitsByDonor(r),
        this.repo.byClassification(),
        this.repo.orphansByAge(),
        this.repo.familiesWithoutBenefit(staleDays),
        this.repo.counts(),
      ]);
    return {
      range: { from: r.from ?? null, to: r.to ?? null, unit },
      totals,
      counts,
      cash,
      martyrsTrend,
      benefitsTrend,
      byType,
      byDonor,
      byClassification,
      orphansByAge,
      stale: { days: staleDays, ...stale },
    };
  }
}
