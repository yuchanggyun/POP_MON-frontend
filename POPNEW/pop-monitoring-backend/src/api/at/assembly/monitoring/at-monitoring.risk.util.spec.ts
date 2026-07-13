import {
  DELIVERY_THRESHOLD_DAYS,
  buildDeliveryRiskByPlan,
  computeDeliveryRisk,
  deliveryPlanKey,
  elapsedDaysFromPlanNo,
  summarizeDeliveryRisk,
} from './at-monitoring.risk.util';

const TODAY = '20260713';

const risk = (over: {
  prodPlanNo?: string;
  workStatusName?: string;
  doneSteps?: number;
  totalSteps?: number;
}) =>
  computeDeliveryRisk({
    prodPlanNo: over.prodPlanNo ?? 'AT202606080010',
    workStatusName: over.workStatusName ?? '부분진행',
    doneSteps: over.doneSteps ?? 0,
    totalSteps: over.totalSteps ?? 3,
    todayYmd: TODAY,
  });

describe('at-monitoring.risk.util', () => {
  describe('elapsedDaysFromPlanNo', () => {
    it("'AT'+yyyymmdd 패턴에서 경과일을 센다", () => {
      expect(elapsedDaysFromPlanNo('AT202607060001', TODAY)).toBe(7);
      expect(elapsedDaysFromPlanNo('AT202509240003', TODAY)).toBe(292);
    });

    it('비정형 플랜번호는 0 (보수적 정상 방향)', () => {
      expect(elapsedDaysFromPlanNo('MANUAL-001', TODAY)).toBe(0);
      expect(elapsedDaysFromPlanNo('', TODAY)).toBe(0);
    });

    it('미래 계획일은 0으로 클램프', () => {
      expect(elapsedDaysFromPlanNo('AT202608010001', TODAY)).toBe(0);
    });
  });

  describe('computeDeliveryRisk — 규칙 v1 경계', () => {
    it('위험: 경과 ≥ 18d && 진행 < 50%', () => {
      // 35d, 0/3 (실측 클러스터)
      expect(risk({ prodPlanNo: 'AT202606080010' }).level).toBe('risk');
      // 292d 살아있는 이월 0/1
      expect(
        risk({ prodPlanNo: 'AT202509240003', doneSteps: 0, totalSteps: 1 })
          .level,
      ).toBe('risk');
      // 경계: 정확히 18d, 1/3(33%)
      expect(
        risk({ prodPlanNo: 'AT202606250001', doneSteps: 1, totalSteps: 3 })
          .level,
      ).toBe('risk');
    });

    it('주의: 경과 ≥ 18d 이지만 진행 ≥ 50% (진행 중 지연)', () => {
      // 63d, 2/3 (실측: 진행 중 로트)
      expect(
        risk({ prodPlanNo: 'AT202605110001', doneSteps: 2, totalSteps: 3 })
          .level,
      ).toBe('warn');
    });

    it('주의: 경과 < 18d 라도 기대 대비 25%p+ 뒤처짐 (lag ≥ 0.25)', () => {
      // 7d 0/3: expected 7/18=0.389, lag 0.389
      expect(risk({ prodPlanNo: 'AT202607060001' }).level).toBe('warn');
      // 12d 0/3: expected 0.667 → warn (elapsed<18)
      expect(risk({ prodPlanNo: 'AT202607010204' }).level).toBe('warn');
    });

    it('정상: 기대선 위 진행', () => {
      // 7d 1/3: lag 0.056
      expect(
        risk({ prodPlanNo: 'AT202607060001', doneSteps: 1, totalSteps: 3 })
          .level,
      ).toBe('ok');
      // 경계 직전: 17d 2/3 → expected 0.944, actual 0.667, lag 0.278 → warn 아님?
      // lag=0.278 ≥ 0.25 → warn. 정상 반례로 17d 3/4 (lag 0.194)
      expect(
        risk({ prodPlanNo: 'AT202606260001', doneSteps: 3, totalSteps: 4 })
          .level,
      ).toBe('ok');
    });

    it('제외(null): 스텝 전량완료 또는 플랜상태 전체완료/완료', () => {
      expect(
        risk({ prodPlanNo: 'AT202606010065', doneSteps: 3, totalSteps: 3 })
          .level,
      ).toBeNull();
      expect(risk({ workStatusName: '전체완료' }).level).toBeNull();
      expect(risk({ workStatusName: '완료' }).level).toBeNull();
    });

    it('스텝 0개 행은 진행 0으로 산정 (경과만으로 판정)', () => {
      const r = risk({ prodPlanNo: 'AT202606080001', totalSteps: 0 });
      expect(r.level).toBe('risk'); // 35d, actual 0
      expect(r.totalSteps).toBe(0);
    });

    it('비정형 플랜번호 → elapsed 0 → 정상', () => {
      expect(risk({ prodPlanNo: 'MANUAL-001' }).level).toBe('ok');
    });

    it('부가 필드: elapsedDays/doneSteps/totalSteps 반환', () => {
      const r = risk({ prodPlanNo: 'AT202607060001', doneSteps: 1 });
      expect(r).toMatchObject({ elapsedDays: 7, doneSteps: 1, totalSteps: 3 });
    });
  });

  describe('buildDeliveryRiskByPlan + summarizeDeliveryRisk', () => {
    const plans = [
      // 35d 0/2 → risk
      {
        prodPlanSeq: 1,
        procLocSeq: 36,
        prodPlanNo: 'AT202606080001',
        workStatusName: '미진행',
      },
      // 7d 1/1 스텝완료 → excluded
      {
        prodPlanSeq: 2,
        procLocSeq: 36,
        prodPlanNo: 'AT202607060001',
        workStatusName: '부분진행',
      },
      // 7d 0/1 → warn (lag 0.389)
      {
        prodPlanSeq: 2,
        procLocSeq: 37,
        prodPlanNo: 'AT202607060001',
        workStatusName: '미진행',
      },
      // 7d 스텝 매칭 없음 → lag 0.389 → warn
      {
        prodPlanSeq: 3,
        procLocSeq: 38,
        prodPlanNo: 'AT202607060002',
        workStatusName: '미진행',
      },
    ];
    const procs = [
      { prodPlanSeq: 1, procLocSeq: 36, workStatusName: '미진행' },
      { prodPlanSeq: 1, procLocSeq: 36, workStatusName: '부분진행' },
      { prodPlanSeq: 2, procLocSeq: 36, workStatusName: '전체완료' },
      { prodPlanSeq: 2, procLocSeq: 37, workStatusName: '작업중' },
      // 다른 로케이션 스텝은 (2,36)에 섞이지 않아야 함
    ];

    it('(플랜,위치) 단위로 스텝을 묶어 행별 리스크를 만든다', () => {
      const byPlan = buildDeliveryRiskByPlan(plans, procs, TODAY);
      expect(byPlan.get(deliveryPlanKey(1, 36))?.level).toBe('risk');
      expect(byPlan.get(deliveryPlanKey(2, 36))?.level).toBeNull(); // 1/1 완료
      expect(byPlan.get(deliveryPlanKey(2, 37))?.level).toBe('warn');
      expect(byPlan.get(deliveryPlanKey(3, 38))?.level).toBe('warn');
      expect(byPlan.get(deliveryPlanKey(2, 36))?.doneSteps).toBe(1);
    });

    it('summarize: 레벨별 카운트 + 제외 수', () => {
      const byPlan = buildDeliveryRiskByPlan(plans, procs, TODAY);
      expect(summarizeDeliveryRisk([...byPlan.values()])).toEqual({
        risk: 1,
        warn: 2,
        ok: 0,
        excluded: 1,
      });
    });
  });

  it('임계 상수는 실측 P90=18일', () => {
    expect(DELIVERY_THRESHOLD_DAYS).toBe(18);
  });
});
