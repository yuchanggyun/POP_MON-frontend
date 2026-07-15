import {
  DELIVERY_THRESHOLD_DAYS,
  STD_ACTUAL_RATIO,
  buildDeliveryRiskByPlan,
  computeDeliveryRisk,
  deliveryPlanKey,
  deliveryPriorityScore,
  elapsedDaysFromPlanNo,
  stdExpectedDaysFromMinutes,
  stdRatioOf,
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

  // ===== v2 (A안): 판정 유지 + 표현 고도화 (2026-07-15) =====

  describe('stdExpectedDaysFromMinutes — 표준공수(분)→기대 소요일', () => {
    it('배수(0.70) 적용 후 8h/일 환산', () => {
      // 960분=2일치 표준공수 × 0.70 = 1.4일
      expect(stdExpectedDaysFromMinutes(960)).toBeCloseTo(1.4);
      expect(STD_ACTUAL_RATIO).toBe(0.7);
    });
    it('0/음수/미등록은 null', () => {
      expect(stdExpectedDaysFromMinutes(0)).toBeNull();
      expect(stdExpectedDaysFromMinutes(null)).toBeNull();
    });
  });

  describe('stdRatioOf — 경과일 / 표준 기대일 (표준 대비 배수)', () => {
    it('배수 소수1자리', () => {
      expect(stdRatioOf(18, 6)).toBe(3); // 표준 6일 기대인데 18일 경과 = 3배
      expect(stdRatioOf(7, 2)).toBe(3.5);
    });
    it('기대일 없거나 0이면 null', () => {
      expect(stdRatioOf(18, null)).toBeNull();
      expect(stdRatioOf(18, 0)).toBeNull();
    });
  });

  describe('deliveryPriorityScore — 레벨 우선 + 경과 + 로트수량 가중', () => {
    it('위험>주의>정상 레벨 우선 (같은 조건이면 레벨이 지배)', () => {
      expect(deliveryPriorityScore('risk', 5, 1)).toBeGreaterThan(
        deliveryPriorityScore('warn', 5, 100),
      );
      expect(deliveryPriorityScore('warn', 5, 1)).toBeGreaterThan(
        deliveryPriorityScore('ok', 5, 100),
      );
    });
    it('같은 레벨: 경과일 김 + 로트수량 큰 것이 상위', () => {
      // 같은 위험 레벨, 경과 동일 → 로트수량 큰 쪽이 높음
      expect(deliveryPriorityScore('risk', 30, 20)).toBeGreaterThan(
        deliveryPriorityScore('risk', 30, 1),
      );
      // 로트수량 동일 → 경과 긴 쪽이 높음
      expect(deliveryPriorityScore('risk', 60, 5)).toBeGreaterThan(
        deliveryPriorityScore('risk', 30, 5),
      );
    });
    it('로트수량은 캡(100)으로 극단 로트 폭주 방지', () => {
      expect(deliveryPriorityScore('risk', 10, 350)).toBe(
        deliveryPriorityScore('risk', 10, 100),
      );
    });
    it('제외(null 레벨)는 0', () => {
      expect(deliveryPriorityScore(null, 100, 100)).toBe(0);
    });
  });

  describe('computeDeliveryRisk v2 필드 (판정 불변 + lotQty/stdRatio/priorityScore)', () => {
    it('lotQty·표준기대일 주입 시 stdRatio·priorityScore 산출, level은 v1과 동일', () => {
      const r = computeDeliveryRisk({
        prodPlanNo: 'AT202606080010', // 35d
        workStatusName: '부분진행',
        doneSteps: 0,
        totalSteps: 3,
        todayYmd: TODAY,
        lotQty: 10,
        stdExpectedMinutes: 6 * 480, // 6일치 표준공수
      });
      expect(r.level).toBe('risk'); // 판정 불변
      expect(r.lotQty).toBe(10);
      expect(r.stdExpectedDays).toBeCloseTo(6 * 0.7); // 4.2일
      expect(r.stdRatio).toBe(stdRatioOf(35, 6 * 0.7));
      expect(r.priorityScore).toBe(deliveryPriorityScore('risk', 35, 10));
    });
    it('표준공수 미등록: stdRatio null, priorityScore는 여전히 산출', () => {
      const r = computeDeliveryRisk({
        prodPlanNo: 'AT202606080010',
        workStatusName: '부분진행',
        doneSteps: 0,
        totalSteps: 3,
        todayYmd: TODAY,
        lotQty: 5,
        stdExpectedMinutes: 0,
      });
      expect(r.stdRatio).toBeNull();
      expect(r.priorityScore).toBeGreaterThan(0);
    });
    it('옵션 미주입(v1 호출)은 lotQty 0·stdRatio null·priorityScore 산출 (하위호환)', () => {
      const r = risk({ prodPlanNo: 'AT202606080010' });
      expect(r.lotQty).toBe(0);
      expect(r.stdRatio).toBeNull();
      expect(r.priorityScore).toBe(deliveryPriorityScore('risk', 35, 0));
    });
  });

  describe('buildDeliveryRiskByPlan v2 — 로트수량·공정 표준공수 주입', () => {
    const plans = [
      {
        prodPlanSeq: 1,
        procLocSeq: 36,
        prodPlanNo: 'AT202606080001', // 35d
        workStatusName: '미진행',
        plannedQty: 12,
      },
    ];
    const procs = [
      {
        prodPlanSeq: 1,
        procLocSeq: 36,
        workStatusName: '미진행',
        procTypeSeq: 10,
        procSeq: 100,
      },
      {
        prodPlanSeq: 1,
        procLocSeq: 36,
        workStatusName: '미진행',
        procTypeSeq: 10,
        procSeq: 101,
      },
    ];
    // (procTypeSeq, procSeq) → 표준공수(분)
    const stdMinByProc = new Map<string, number>([
      ['10:100', 480],
      ['10:101', 480],
    ]);

    it('로트 표준공수 합 = 스텝별 합, lotQty=plannedQty 반영', () => {
      const byPlan = buildDeliveryRiskByPlan(plans, procs, TODAY, {
        lotQtyByPlanSeq: new Map([[1, 12]]),
        stdMinutesByProc: stdMinByProc,
      });
      const r = byPlan.get(deliveryPlanKey(1, 36))!;
      expect(r.lotQty).toBe(12);
      // 표준공수 합 960분 → 기대 960/480*0.7=1.4일, 35일 경과 → 25배
      expect(r.stdExpectedDays).toBeCloseTo(1.4);
      expect(r.stdRatio).toBe(stdRatioOf(r.elapsedDays, 1.4));
    });

    it('옵션 없이 호출 시 v1 동작 (lotQty 0)', () => {
      const byPlan = buildDeliveryRiskByPlan(plans, procs, TODAY);
      expect(byPlan.get(deliveryPlanKey(1, 36))!.lotQty).toBe(0);
    });
  });
});
