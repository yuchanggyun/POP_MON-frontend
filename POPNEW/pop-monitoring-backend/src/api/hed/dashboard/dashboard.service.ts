import { Injectable } from '@nestjs/common';
import { HedDashboardRepository } from './dashboard.repository';
import { buildTrend, pct, round1, TrendPoint } from './dashboard.mapper';

export type BuKey = 'fe' | 'cp';
const FACT_UNIT: Record<BuKey, number> = { fe: 3, cp: 2 };
const TOP_N = 5;

export interface HedDashboardData {
  bu: BuKey;
  factUnit: number;
  year: number;
  kpi: {
    targetUnits: number;
    shippedUnits: number;
    achieveRate: number | null;
    avgLeadDays: number | null;
    completionRate: number | null;
    procErrorCount: number;
    cumulativeManDays: number;
  };
  trend: TrendPoint[];
  leadtimeWorst: Array<{
    modelSeq: number;
    modelName: string;
    units: number;
    stdLeadDays: number | null;
    actLeadDays: number | null;
    achieveRate: number | null;
  }>;
  procErrorTypes: Array<{
    stopType: number;
    typeName: string;
    cnt: number;
    lossHours: number;
    ratio: number | null;
  }>;
}

@Injectable()
export class HedDashboardService {
  constructor(private readonly repo: HedDashboardRepository) {}

  async getDashboard(bu: BuKey, year: number): Promise<HedDashboardData> {
    const factUnit = FACT_UNIT[bu];
    const [kpi, trendRows, worst, errs] = await Promise.all([
      this.repo.fetchKpi(factUnit, year),
      this.repo.fetchTrend(factUnit, year),
      this.repo.fetchLeadtimeWorst(factUnit, year, TOP_N),
      this.repo.fetchProcErrorTypes(factUnit, year, TOP_N),
    ]);
    return {
      bu,
      factUnit,
      year,
      kpi: {
        targetUnits: kpi.target,
        shippedUnits: kpi.shipped,
        achieveRate: pct(kpi.shipped, kpi.target),
        avgLeadDays: round1(kpi.avgLead),
        completionRate: pct(kpi.done, kpi.total),
        procErrorCount: kpi.errors,
        cumulativeManDays: round1(kpi.manDays) ?? 0,
      },
      trend: buildTrend(trendRows, year),
      leadtimeWorst: worst.map((w) => ({
        modelSeq: w.modelSeq,
        modelName: w.modelName || `모델 ${w.modelSeq}`,
        units: w.units,
        stdLeadDays: round1(w.stdLeadDays),
        actLeadDays: round1(w.actLeadDays),
        achieveRate:
          w.stdLeadDays == null || w.actLeadDays == null
            ? null
            : pct(w.stdLeadDays, w.actLeadDays),
      })),
      procErrorTypes: errs.map((e) => ({
        stopType: e.stopType,
        typeName: e.typeName || String(e.stopType),
        cnt: e.cnt,
        lossHours: round1(e.lossHours) ?? 0,
        ratio: round1(e.ratio),
      })),
    };
  }
}
