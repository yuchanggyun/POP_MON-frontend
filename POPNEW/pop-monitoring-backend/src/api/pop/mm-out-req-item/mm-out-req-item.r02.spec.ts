// R02 회귀 방지 — QA 적대적 검증(Q1~Q14) + 설계자1 R02 지시 반영분.
//
// 각 테스트는 "이 결함이 다시 들어오면 빨간불"이 되도록 쓴다.
// ⚠ 자기참조 단언 금지(QA Q7): 구현이 만든 값을 구현으로 검증하면 항상 참이 된다.
import {
  escapeLikeLiteral,
  maxRangeDaysFor,
  PROG_STATUS_CODES,
  USE_TYPE_CODES,
  MM_OUT_REQ_ITEM_MAX_RANGE_DAYS,
  MM_OUT_REQ_ITEM_MAX_RANGE_DAYS_BY_FACT_UNIT,
} from './mm-out-req-item.util';

describe('R02 — QA 지적 회귀 방지', () => {
  /* ---------------- Q1 페이징 무결성 ----------------
   *
   * 여기 있던 "결정적 정렬" 테스트 4건은 **삭제했다.**
   *
   * 이유: 그 테스트들은 `sortMmOutReqItemRows()`를 호출해 그 결과가 정렬돼 있는지
   *       확인하는 자기참조였다. 정렬 함수가 정렬을 하는지만 보므로,
   *       **정작 결함의 본체인 "페이지마다 SP를 다시 돌린다"는 항상 초록이었다.**
   *       (G1-10 근거: 자기참조 테스트는 게이트가 아니다)
   *
   * 대체: `mm-out-req-item.paging.spec.ts` (G1-1)
   *       — SP 실행 횟수를 세고, SP 반환순서를 매 호출 뒤섞어 R-06을 재현한다.
   *         재실행 방식으로 되돌리면 그 테스트가 즉시 빨간불이 된다.
   */

  /* ---------------- P1 행 예산 게이트 ---------------- */
  describe('🔴 P1 — 사업장별 기간 상한표는 **폐지됐다** (2026-07-29)', () => {
    // R02 당시엔 이 표가 최선이었다. 그러나 표의 값은 `_WEB` 사본 개정 **전**의
    // SP 성능에서 나왔고, 개정으로 같은 조회가 15배 빨라지면서 표가 이득을 되돌렸다.
    //   실측: FU=3 작업일 31일 = SP 10.2초인데 표는 "최대 4일"로 8ms 만에 거절
    // 기간은 비용의 **대리변수**였다. 지금은 사전 COUNT(L·W)로 비용을 직접 잰다.
    // 대리변수와 실측이 충돌하면 실측이 이긴다.

    it('★ 사업장별 분기가 사라졌다 — 어떤 사업장이든 같은 상한', () => {
      const days = [2, 3, 4, 5, 6, 9, 10, 15, 16, 99, undefined].map((fu) =>
        maxRangeDaysFor(fu),
      );
      expect(new Set(days).size).toBe(1);
      expect(days[0]).toBe(MM_OUT_REQ_ITEM_MAX_RANGE_DAYS);
    });

    it('★ 남은 상한은 비용 게이트가 아니라 입력 위생이다 (1년)', () => {
      // 이 값이 다시 30일대로 내려가면, 비용을 직접 재는 게이트를 두고도
      // 대리변수가 판정을 가로채는 옛 상태로 되돌아간 것이다.
      expect(MM_OUT_REQ_ITEM_MAX_RANGE_DAYS).toBeGreaterThanOrEqual(366);
    });

    it('★ 폐지된 상수표는 비어 있다 (조용히 되살아나지 않게)', () => {
      expect(
        Object.keys(MM_OUT_REQ_ITEM_MAX_RANGE_DAYS_BY_FACT_UNIT),
      ).toHaveLength(0);
    });
  });

  /* ---------------- Q8 LIKE 이스케이프 ---------------- */
  describe('🟡 Q8 — LIKE 와일드카드 이스케이프', () => {
    it.each([
      ['%', '[%]'],
      ['_', '[_]'],
      ['[', '[[]'],
      ['a%b_c', 'a[%]b[_]c'],
    ])('%s → %s', (input, expected) => {
      expect(escapeLikeLiteral(input)).toBe(expected);
    });

    it('일반 문자는 그대로 둔다', () => {
      expect(escapeLikeLiteral('HOSE-001')).toBe('HOSE-001');
      expect(escapeLikeLiteral('유압생산팀')).toBe('유압생산팀');
    });
  });

  /* ---------------- Q11 코드 화이트리스트 ---------------- */
  describe('🟢 Q11 — 무효 코드가 조용히 0행이 되지 않게 화이트리스트', () => {
    it('진행상태 코드표는 전체(0) + 6036001~6036006', () => {
      expect([...PROG_STATUS_CODES]).toEqual([
        0, 6036001, 6036002, 6036003, 6036004, 6036005, 6036006,
      ]);
      expect(PROG_STATUS_CODES).not.toContain(9999999);
    });

    it('출고구분은 이 화면에서 유효한 2개 + 전체만 (QA Q14)', () => {
      expect([...USE_TYPE_CODES]).toEqual([0, 6044001, 6044002]);
      // SP가 구조적으로 제외하는 코드는 받지 않는다
      expect(USE_TYPE_CODES).not.toContain(6044005);
      expect(USE_TYPE_CODES).not.toContain(6044010);
    });
  });
});
