import {
  MAX_PLANS_PER_LOCATION,
  SELECTED_PLAN_STATUSES,
  classifyCarryover,
  partitionPlansByFreshness,
  selectPlansForProcStatus,
} from './at-monitoring.selection.util';

const plan = (workStatusName: string, prodPlanNo = 'AT20260701001') => ({
  workStatusName,
  prodPlanNo,
});

const carryPlan = (
  prodPlanSeq: number,
  prodPlanNo: string,
  workStatusName = '미진행',
) => ({ prodPlanSeq, prodPlanNo, workStatusName });

describe('at-monitoring.selection.util', () => {
  describe('selectPlansForProcStatus (Phase1: 윈도우 내 미진행 포함)', () => {
    it('활성 상태(작업중/공정이상/부분진행)는 선별한다', () => {
      const plans = [plan('작업중'), plan('공정이상'), plan('부분진행')];
      const { selected } = selectPlansForProcStatus(plans, 'AT20260713');
      expect(selected).toHaveLength(3);
    });

    it('미진행 플랜을 선별한다 (2026-07-13 GAP 해소 — 대기 뷰 도달 보장)', () => {
      const plans = [plan('미진행'), plan('작업중')];
      const { selected } = selectPlansForProcStatus(plans, 'AT20260713');
      expect(selected).toHaveLength(2);
      expect(SELECTED_PLAN_STATUSES.has('미진행')).toBe(true);
    });

    it('금일번호 플랜은 상태와 무관하게 선별한다', () => {
      const plans = [plan('완료', 'AT20260713003')];
      const { selected } = selectPlansForProcStatus(plans, 'AT20260713');
      expect(selected).toHaveLength(1);
    });

    it('완료/전체완료/자동종료/중단(비금일)은 제외한다', () => {
      const plans = [
        plan('완료'),
        plan('전체완료'),
        plan('자동종료'),
        plan('중단'),
      ];
      const { selected } = selectPlansForProcStatus(plans, 'AT20260713');
      expect(selected).toHaveLength(0);
    });

    it('캡 초과분은 절단하고 overflow로 보고한다', () => {
      const plans = Array.from({ length: MAX_PLANS_PER_LOCATION + 5 }, () =>
        plan('미진행'),
      );
      const { selected, overflow } = selectPlansForProcStatus(
        plans,
        'AT20260713',
      );
      expect(selected).toHaveLength(MAX_PLANS_PER_LOCATION);
      expect(overflow).toBe(5);
    });

    it('캡 이내면 절단 없이 전량 반환한다 (overflow=0)', () => {
      const plans = Array.from({ length: 13 }, () => plan('부분진행'));
      const { selected, overflow } = selectPlansForProcStatus(
        plans,
        'AT20260713',
      );
      expect(selected).toHaveLength(13);
      expect(overflow).toBe(0);
    });
  });

  describe('partitionPlansByFreshness (2계층 캐시 분류)', () => {
    const freshStart = '20260630';

    it('신선윈도우 내 플랜은 상태 무관 fresh', () => {
      const plans = [
        plan('미진행', 'AT202607010001'),
        plan('부분진행', 'AT202607130002'),
      ];
      const { fresh, archive } = partitionPlansByFreshness(plans, freshStart);
      expect(fresh).toHaveLength(2);
      expect(archive).toHaveLength(0);
    });

    it('윈도우 밖 미진행/부분진행(이월 fossil)은 archive', () => {
      const plans = [
        plan('미진행', 'AT202605010001'),
        plan('부분진행', 'AT202606080002'),
      ];
      const { fresh, archive } = partitionPlansByFreshness(plans, freshStart);
      expect(fresh).toHaveLength(0);
      expect(archive).toHaveLength(2);
    });

    it('윈도우 밖이라도 작업중/공정이상이면 fresh로 승격 (재작업 감지)', () => {
      const plans = [
        plan('작업중', 'AT202605010001'),
        plan('공정이상', 'AT202606080002'),
      ];
      const { fresh, archive } = partitionPlansByFreshness(plans, freshStart);
      expect(fresh).toHaveLength(2);
      expect(archive).toHaveLength(0);
    });

    it('플랜번호가 날짜 패턴이 아니면 안전하게 fresh 취급', () => {
      const plans = [plan('미진행', 'ATX-SPECIAL-01')];
      const { fresh, archive } = partitionPlansByFreshness(plans, freshStart);
      expect(fresh).toHaveLength(1);
      expect(archive).toHaveLength(0);
    });
  });

  describe('classifyCarryover (60일 무활동 fossil 컷 — 사용자 결정 2026-07-13)', () => {
    const freshStart = '20260630'; // 14일 신선윈도우 시작
    const cutoff = '20260514'; // 오늘-60일

    it('신선윈도우 내 플랜은 활동 무관 live', () => {
      const plans = [carryPlan(1, 'AT202607010001')];
      const { live, fossil } = classifyCarryover(
        plans,
        freshStart,
        cutoff,
        new Map(),
      );
      expect(live).toHaveLength(1);
      expect(fossil).toHaveLength(0);
    });

    it('윈도우 밖이라도 최근 활동(컷 이내)이 있으면 live — 계획일 단독 컷 금지', () => {
      // 실측 사례 AT202509240003: 계획일 292일 전인데 최종 작업 3일 전
      const plans = [carryPlan(2, 'AT202509240003')];
      const lastAct = new Map([[2, '20260710']]);
      const { live, fossil } = classifyCarryover(
        plans,
        freshStart,
        cutoff,
        lastAct,
      );
      expect(live).toHaveLength(1);
      expect(fossil).toHaveLength(0);
    });

    it('윈도우 밖 + 활동 전무 + 계획일이 컷 이전이면 fossil', () => {
      const plans = [carryPlan(3, 'AT202506040004')];
      const { live, fossil } = classifyCarryover(
        plans,
        freshStart,
        cutoff,
        new Map(),
      );
      expect(live).toHaveLength(0);
      expect(fossil).toHaveLength(1);
    });

    it('윈도우 밖 + 활동 전무여도 계획일이 컷 이내면 live (계획일 폴백)', () => {
      const plans = [carryPlan(4, 'AT202606080005')];
      const { live, fossil } = classifyCarryover(
        plans,
        freshStart,
        cutoff,
        new Map(),
      );
      expect(live).toHaveLength(1);
      expect(fossil).toHaveLength(0);
    });

    it('윈도우 밖 + 마지막 활동이 컷 이전이면 fossil (옛 활동은 생존 신호 아님)', () => {
      const plans = [carryPlan(5, 'AT202506030158')];
      const lastAct = new Map([[5, '20250820']]);
      const { live, fossil } = classifyCarryover(
        plans,
        freshStart,
        cutoff,
        lastAct,
      );
      expect(live).toHaveLength(0);
      expect(fossil).toHaveLength(1);
    });

    it('플랜번호가 날짜 패턴이 아니면 안전하게 live 취급', () => {
      const plans = [carryPlan(6, 'ATX-SPECIAL-01')];
      const { live, fossil } = classifyCarryover(
        plans,
        freshStart,
        cutoff,
        new Map(),
      );
      expect(live).toHaveLength(1);
      expect(fossil).toHaveLength(0);
    });

    it('혼합 입력에서 입력 순서를 보존하며 분류한다', () => {
      const plans = [
        carryPlan(10, 'AT202607130001'), // fresh live
        carryPlan(11, 'AT202506040001'), // fossil (활동 전무)
        carryPlan(12, 'AT202506080001', '부분진행'), // live (최근 활동)
      ];
      const lastAct = new Map([[12, '20260620']]);
      const { live, fossil } = classifyCarryover(
        plans,
        freshStart,
        cutoff,
        lastAct,
      );
      expect(live.map((p) => p.prodPlanSeq)).toEqual([10, 12]);
      expect(fossil.map((p) => p.prodPlanSeq)).toEqual([11]);
    });
  });

  describe('MAX_PLANS_PER_LOCATION (실측 근거 캡)', () => {
    it('60일 윈도우 실측 최대치(71, 2026-07-13)를 상회한다', () => {
      // 구캡 12는 14일 윈도우 실측 loc당 13건으로 절단 발생.
      // 60일 윈도우 전환(사용자 결정 2026-07-13) 후 실측 최대는
      // loc=39 기준 71건(이월 미완료 58 + 윈도우 내 13) — 절단 없어야 한다.
      expect(MAX_PLANS_PER_LOCATION).toBeGreaterThanOrEqual(75);
    });
  });
});
