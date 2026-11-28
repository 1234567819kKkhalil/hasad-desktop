import { Injectable } from '@nestjs/common';
import { AlertsRepository } from './alerts.repository.js';
import { MartyrsService } from '../martyrs/martyrs.service.js';
import { StatsService } from '../stats/stats.service.js';
import { BackupsService } from '../backups/backups.service.js';

export type AlertSeverity = 'high' | 'medium' | 'low';

export interface AlertItem {
  type: 'missingDocs' | 'nearAdult' | 'staleFamily' | 'duplicateId' | 'duplicateName' | 'backup';
  severity: AlertSeverity;
  martyrId?: string;
  title: string;
  meta?: Record<string, unknown>;
}

@Injectable()
export class AlertsService {
  constructor(
    private readonly repo: AlertsRepository,
    private readonly martyrs: MartyrsService,
    private readonly stats: StatsService,
    private readonly backups: BackupsService,
  ) {}

  async all(opts: { staleDays?: number; nearAdultDays?: number } = {}) {
    const staleDays = opts.staleDays ?? 90;
    const nearDays = opts.nearAdultDays ?? 90;
    const now = new Date();
    const adultLine = new Date(now);
    adultLine.setFullYear(now.getFullYear() - 18);
    const soon = new Date(adultLine);
    soon.setDate(soon.getDate() + nearDays);

    const [families, nearAdult, adults, stale, dupIds, dupNames, backup] = await Promise.all([
      this.repo.familiesForCompleteness(),
      this.repo.childrenBornBetween(adultLine, soon),
      this.repo.countChildrenBornBefore(adultLine),
      this.stats.staleFamilies(staleDays, 200),
      this.repo.duplicateIds(),
      this.repo.duplicateNames(),
      this.backups.health(),
    ]);

    const items: AlertItem[] = [];

    if (!backup.ok)
      items.push({ type: 'backup', severity: 'high', title: backup.reason, meta: backup });

    for (const f of families) {
      const c = this.martyrs.completeness(f);
      if (c.percent < 100)
        items.push({
          type: 'missingDocs',
          severity: c.percent < 50 ? 'high' : 'medium',
          martyrId: f.id,
          title: f.fullName,
          meta: { percent: c.percent, missing: c.missing, fileNumber: f.fileNumber },
        });
    }

    for (const ch of nearAdult) {
      const turns = new Date(ch.birthDate!);
      turns.setFullYear(turns.getFullYear() + 18);
      items.push({
        type: 'nearAdult',
        severity: 'low',
        martyrId: ch.martyr.id,
        title: ch.fullName,
        meta: { martyr: ch.martyr.fullName, turns18On: turns, childId: ch.id },
      });
    }

    for (const s of stale.items)
      items.push({
        type: 'staleFamily',
        severity: s.last ? 'medium' : 'high',
        martyrId: s.id,
        title: s.fullName,
        meta: { lastBenefit: s.last, days: staleDays, fileNumber: s.fileNumber },
      });

    for (const d of dupIds)
      items.push({ type: 'duplicateId', severity: 'high', title: d.nationalId, meta: { families: d.families, names: d.names } });
    for (const d of dupNames)
      items.push({ type: 'duplicateName', severity: 'medium', title: d.names[0], meta: { ids: d.ids, names: d.names } });

    const counts = items.reduce<Record<string, number>>((acc, i) => ((acc[i.type] = (acc[i.type] ?? 0) + 1), acc), {});
    return { total: items.length, counts, adults, staleTotal: stale.count, items };
  }

  async count() {
    const a = await this.all();
    return { total: a.total, counts: a.counts };
  }
}
