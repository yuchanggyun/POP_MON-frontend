import {
  MAX_PLANS_PER_LOCATION,
  SELECTED_PLAN_STATUSES,
  partitionPlansByFreshness,
  selectPlansForProcStatus,
} from './at-monitoring.selection.util';

const plan = (workStatusName: string, prodPlanNo = 'AT20260701001') => ({
  workStatusName,
  prodPlanNo,
});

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

  describe('MAX_PLANS_PER_LOCATION (실측 근거 캡)', () => {
    it('60일 윈도우 실측 최대치(71, 2026-07-13)를 상회한다', () => {
      // 구캡 12는 14일 윈도우 실측 loc당 13건으로 절단 발생.
      // 60일 윈도우 전환(사용자 결정 2026-07-13) 후 실측 최대는
      // loc=39 기준 71건(이월 미완료 58 + 윈도우 내 13) — 절단 없어야 한다.
      expect(MAX_PLANS_PER_LOCATION).toBeGreaterThanOrEqual(75);
    });
  });
});
