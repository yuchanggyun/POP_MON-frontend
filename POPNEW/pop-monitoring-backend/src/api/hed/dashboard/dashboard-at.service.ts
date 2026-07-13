// src/api/hed/dashboard/dashboard-at.service.ts
import { Injectable } from '@nestjs/common';
import { HedAtDashboardRepository } from './dashboard-at.repository';
import { buildTrend, pct, round1, TrendPoint } from './dashboard.mapper';

const AT_FACT_UNIT = 4;
const TOP_N = 5;
const FOSSIL_CUT_DAYS = 60; // 지연로트 fossil 컷 (AT 이월 정책과 일관)

export interface AtDashboardData {
  bu: 'at';
  factUnit: number;
  year: number;
  kpi: {
    planQty: number;
    doneQty: number;
    achieveRate: number | null;
    lotsTotal: number;
    lotsDone: number;
    lotsActive: number;
    lotsWaiting: number;
    avgLotLeadDays: number | null;
    procErrorCount: number;
    cumulativeManDays: number;
  };
  trend: TrendPoint[];
  leadtimeWorst: Array<{
    modelSeq: number;
    modelName: string;
    lots: number;
    planDays: number | null;
    actDays: number | null;
    achieveRate: number | null;
  }>;
  delayedLots: Array<{
    prodPlanSeq: number;
    prodPlanNo: string;
    modelName: string;
    planQty: number;
    doneQty: number;
    progressRate: number | null;
    delayDays: number;
  }>;
}

const ymd = (d: Date): string =>
  `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;

@Injectable()
export class HedAtDashboardService {
  constructor(private readonly repo: HedAtDashboardRepository) {}

  async getAtDashboard(year: number): Promise<AtDashboardData> {
    const today = ymd(new Date());
    const cut = ymd(new Date(Date.now() - FOSSIL_CUT_DAYS * 24 * 3600 * 1000));
    const [kpi, trendRows, worst, delayed] = await Promise.all([
      this.repo.fetchKpi(year),
      this.repo.fetchTrend(year),
      this.repo.fetchLeadtimeWorst(year, TOP_N),
      this.repo.fetchDelayedLots(today, cut, TOP_N),
    ]);
    return {
      bu: 'at',
      factUnit: AT_FACT_UNIT,
      year,
      kpi: {
        planQty: kpi.planQty,
        doneQty: kpi.doneQty,
        achieveRate: pct(kpi.doneQty, kpi.planQty),
        lotsTotal: kpi.lotsTotal,
        lotsDone: kpi.lotsDone,
        lotsActive: kpi.lotsActive,
        lotsWaiting: kpi.lotsWaiting,
        avgLotLeadDays: round1(kpi.avgLotLead),
        procErrorCount: kpi.errors,
        cumulativeManDays: round1(kpi.manDays) ?? 0,
      },
      trend: buildTrend(trendRows, year),
      leadtimeWorst: worst.map((w) => ({
        modelSeq: w.modelSeq,
        modelName: w.modelName || `모델 ${w.modelSeq}`,
        lots: w.lots,
        planDays: round1(w.planDays),
        actDays: round1(w.actDays),
        achieveRate:
          w.planDays == null || w.actDays == null
            ? null
            : pct(w.planDays, w.actDays),
      })),
      delayedLots: delayed.map((d) => ({
        prodPlanSeq: d.prodPlanSeq,
        prodPlanNo: d.prodPlanNo,
        modelName: d.modelName || '-',
        planQty: d.planQty,
        doneQty: d.doneQty,
        progressRate: pct(d.doneQty, d.planQty),
        delayDays: d.delayDays,
      })),
    };
  }
}
