import {
  mapUnitRow,
  percentileNearestRank,
  summarizeByModel,
  summarizeMonthlyTrend,
} from './lead-time.analysis.util';

const dbRow = {
  ProdPlanSeq: 571001,
  SerialNo: '2026_014 ',
  ModelSeq: 20012324,
  ModelName: 'ERL35C ',
  StartDate: '20260501',
  CompleteDate: '20260528',
  ActualDays: 27,
  PlannedDays: 21,
};

const unit = (over: Partial<ReturnType<typeof mapUnitRow>>) => ({
  ...mapUnitRow(dbRow),
  ...over,
});

describe('lead-time.analysis.util', () => {
  describe('mapUnitRow', () => {
    it('트림·숫자 안전화 매핑', () => {
      const u = mapUnitRow(dbRow);
      expect(u.serialNo).toBe('2026_014');
      expect(u.modelName).toBe('ERL35C');
      expect(u.actualDays).toBe(27);
      expect(u.plannedDays).toBe(21);
      expect(u.completeYm).toBe('202605');
    });

    it('계획일 없음(null)은 plannedDays null 보존', () => {
      const u = mapUnitRow({ ...dbRow, PlannedDays: null });
      expect(u.plannedDays).toBeNull();
    });
  });

  describe('percentileNearestRank', () => {
    it('중앙값/P90 nearest-rank (compat100 — PERCENTILE_CONT 불가로 앱 산출)', () => {
      const sorted = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
      expect(percentileNearestRank(sorted, 50)).toBe(5);
      expect(percentileNearestRank(sorted, 90)).toBe(9);
    });

    it('빈 배열은 0', () => {
      expect(percentileNearestRank([], 50)).toBe(0);
    });
  });

  describe('summarizeByModel', () => {
    it('기종별 units/avg/median/p90/max + 계획대비 평균편차', () => {
      const units = [
        unit({ modelSeq: 1, modelName: 'A', actualDays: 10, plannedDays: 8 }),
        unit({ modelSeq: 1, modelName: 'A', actualDays: 20, plannedDays: 8 }),
        unit({ modelSeq: 2, modelName: 'B', actualDays: 5, plannedDays: null }),
      ];
      const models = summarizeByModel(units);
      expect(models).toHaveLength(2);
      const a = models.find((m) => m.modelSeq === 1)!;
      expect(a.units).toBe(2);
      expect(a.avgDays).toBe(15);
      expect(a.maxDays).toBe(20);
      expect(a.avgPlannedDays).toBe(8);
      expect(a.avgGapDays).toBe(7); // 15 - 8
      const b = models.find((m) => m.modelSeq === 2)!;
      expect(b.avgPlannedDays).toBeNull(); // 계획일 전무
      expect(b.avgGapDays).toBeNull();
    });

    it('units 내림차순 정렬', () => {
      const units = [
        unit({ modelSeq: 1, modelName: 'A' }),
        unit({ modelSeq: 2, modelName: 'B' }),
        unit({ modelSeq: 2, modelName: 'B' }),
      ];
      expect(summarizeByModel(units)[0].modelSeq).toBe(2);
    });
  });

  describe('summarizeMonthlyTrend', () => {
    it('완성월(ym) 기준 오름차순 집계', () => {
      const units = [
        unit({ completeYm: '202605', actualDays: 10 }),
        unit({ completeYm: '202606', actualDays: 30 }),
        unit({ completeYm: '202605', actualDays: 20 }),
      ];
      const trend = summarizeMonthlyTrend(units);
      expect(trend.map((t) => t.ym)).toEqual(['202605', '202606']);
      expect(trend[0].units).toBe(2);
      expect(trend[0].avgDays).toBe(15);
    });
  });
});
