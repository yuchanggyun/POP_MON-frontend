// src/api/hed/dashboard/dashboard-at.service.spec.ts
import { HedAtDashboardService } from './dashboard-at.service';
import type { HedAtDashboardRepository } from './dashboard-at.repository';

const repoStub = {
  fetchKpi: jest.fn().mockResolvedValue({
    planQty: 1605, lotsTotal: 193, doneQty: 802,
    lotsDone: 90, lotsActive: 60, lotsWaiting: 43,
    avgLotLead: 8.6666, errors: 2, manDays: 674.775,
  }),
  fetchTrend: jest.fn().mockResolvedValue([
    { yr: '2026', mon: 1, cnt: 300 },
    { yr: '2025', mon: 12, cnt: 250 },
  ]),
  fetchLeadtimeWorst: jest.fn().mockResolvedValue([
    { modelSeq: 20012073, modelName: 'EHB25', lots: 10, planDays: 4, actDays: 9 },
    { modelSeq: 99999999, modelName: null, lots: 2, planDays: null, actDays: 5 },
  ]),
  fetchDelayedLots: jest.fn().mockResolvedValue([
    { prodPlanSeq: 578000, prodPlanNo: 'AT202606300001', modelName: 'EHB30', planQty: 20, doneQty: 12, delayDays: 13 },
    { prodPlanSeq: 578001, prodPlanNo: 'AT202606300002', modelName: '', planQty: 0, doneQty: 0, delayDays: 5 },
  ]),
} as unknown as HedAtDashboardRepository;

describe('HedAtDashboardService', () => {
  const service = new HedAtDashboardService(repoStub);

  it('KPI 매핑: 달성률/평균리드 반올림, 로트 분해 그대로', async () => {
    const d = await service.getAtDashboard(2026);
    expect(d.bu).toBe('at');
    expect(d.factUnit).toBe(4);
    expect(d.kpi.planQty).toBe(1605);
    expect(d.kpi.doneQty).toBe(802);
    expect(d.kpi.achieveRate).toBe(50); // 802/1605*100 = 49.97 → 50.0
    expect(d.kpi.lotsDone + d.kpi.lotsActive + d.kpi.lotsWaiting).toBe(193);
    expect(d.kpi.avgLotLeadDays).toBe(8.7);
    expect(d.kpi.cumulativeManDays).toBe(674.8);
  });

  it('trend: 12개월 채움 + 당해/전년 매핑', async () => {
    const d = await service.getAtDashboard(2026);
    expect(d.trend).toHaveLength(12);
    expect(d.trend[0]).toEqual({ month: 1, current: 300, previous: 0 });
    expect(d.trend[11]).toEqual({ month: 12, current: 0, previous: 250 });
  });

  it('leadtimeWorst: 기종명 폴백 + 달성률 = 계획/실적×100', async () => {
    const d = await service.getAtDashboard(2026);
    expect(d.leadtimeWorst[0].achieveRate).toBe(44.4); // 4/9*100
    expect(d.leadtimeWorst[1].modelName).toBe('모델 99999999');
    expect(d.leadtimeWorst[1].achieveRate).toBeNull();
  });

  it('delayedLots: 진척률 = done/plan×100, plan=0이면 null·기종명 폴백', async () => {
    const d = await service.getAtDashboard(2026);
    expect(d.delayedLots[0].progressRate).toBe(60);
    expect(d.delayedLots[1].progressRate).toBeNull();
    expect(d.delayedLots[1].modelName).toBe('-');
  });

  it('repository에 오늘/컷(YYYYMMDD) 전달', async () => {
    await service.getAtDashboard(2026);
    const [today, cut, top] = (repoStub.fetchDelayedLots as jest.Mock).mock.calls.at(-1)!;
    expect(today).toMatch(/^\d{8}$/);
    expect(cut).toMatch(/^\d{8}$/);
    expect(cut < today).toBe(true);
    expect(top).toBe(5);
  });
});
