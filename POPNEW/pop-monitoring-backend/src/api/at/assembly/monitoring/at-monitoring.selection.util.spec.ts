import {
  MAX_PLANS_PER_LOCATION,
  SELECTED_PLAN_STATUSES,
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

  describe('MAX_PLANS_PER_LOCATION (실측 근거 캡)', () => {
    it('실측 최대치(13, 2026-07-13)를 여유 있게 상회한다', () => {
      // 구캡 12는 2026-07-13 실측에서 loc=36~39 각 13건으로 절단 발생.
      // 14일 윈도우 × 일1건 페이스 대비 2배 이상 여유를 보장한다.
      expect(MAX_PLANS_PER_LOCATION).toBeGreaterThanOrEqual(28);
    });
  });
});
