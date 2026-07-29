// TDD RED → GREEN — 코드헬프 4종(요청부서·요청자·입고창고·출고창고) 계약 테스트.
//
// 실측 근거 (docs/erp-mm-out-web/recon §3.6):
//   _SCACodeHelpDept  seq=10010  → 343행 /    4ms  (BeDeptName/BeDeptSeq)
//   _SCACodeHelpEmp   seq=10009  → 2,936행 / 1,750ms (EmpName/EmpSeq/DeptName)
//   _SCACodeHelpWH    seq=10006  → 396행 /   16ms  (WHName/WHSeq/FactUnitName)
//   ★ 공통: DefQueryOption=0, Keyword='%' 여야 결과가 나온다(빈 Keyword면 0행).
import {
  assertMmOutReqItemSpWhitelisted,
  CODE_HELP_DEF_QUERY_OPTION,
  CODE_HELP_KEYWORD_ALL,
  EMP_SEARCH_MIN_KEYWORD,
  mapDeptRow,
  mapEmpRow,
  mapWarehouseRow,
  MM_OUT_REQ_ITEM_SP_WHITELIST,
} from './mm-out-req-item.util';

describe('mm-out-req-item 코드헬프 계약', () => {
  describe('화이트리스트 등재', () => {
    it.each([
      ['_SCACodeHelpDept', 10010],
      ['_SCACodeHelpEmp', 10009],
      ['_SCACodeHelpWH', 10006],
      ['_SCACodeHelpFactUnit', 60001],
    ])('%s 는 CodeHelpSeq=%i 로 등재된다', (sp, seq) => {
      expect(() => assertMmOutReqItemSpWhitelisted(sp)).not.toThrow();
      const entry = MM_OUT_REQ_ITEM_SP_WHITELIST[
        sp as keyof typeof MM_OUT_REQ_ITEM_SP_WHITELIST
      ] as { codeHelpSeq?: number };
      expect(entry.codeHelpSeq).toBe(seq);
    });

    it('코드헬프도 조회 전용이다 — 저장 계열 SP는 여전히 차단', () => {
      expect(() =>
        assertMmOutReqItemSpWhitelisted('_SCACodeHelpDeptSave'),
      ).toThrow(/not whitelisted/i);
    });
  });

  describe('★ 파라미터 계약 — 실측으로 확정된 값', () => {
    it('DefQueryOption 은 0이다 (1이면 전 조합에서 0행)', () => {
      expect(CODE_HELP_DEF_QUERY_OPTION).toBe(0);
    });

    it("Keyword 기본값은 '%' 다 (빈 문자열이면 0행 — 이 한 글자가 핵심)", () => {
      expect(CODE_HELP_KEYWORD_ALL).toBe('%');
    });
  });

  describe('사원 검색 가드', () => {
    it('사원은 2,936건/1.75초라 전량 전송을 막는 최소 키워드 길이가 있다', () => {
      expect(EMP_SEARCH_MIN_KEYWORD).toBeGreaterThanOrEqual(1);
    });
  });

  describe('행 매핑', () => {
    it('부서: BeDeptSeq/BeDeptName → deptSeq/deptName', () => {
      expect(
        mapDeptRow({
          BeDeptSeq: 982,
          BeDeptName: 'AT구매자재팀  ',
          IsUse: '1',
        }),
      ).toEqual({ deptSeq: 982, deptName: 'AT구매자재팀', isUse: '1' });
    });

    it('사원: EmpSeq/EmpName/DeptName → empSeq/empName/deptName', () => {
      expect(
        mapEmpRow({
          EmpSeq: 3443,
          EmpName: '홍길동',
          EmpID: '202601121',
          DeptName: 'AT구매자재팀',
        }),
      ).toEqual({
        empSeq: 3443,
        empName: '홍길동',
        empId: '202601121',
        deptName: 'AT구매자재팀',
      });
    });

    it('창고: WHSeq/WHName/FactUnitName → whSeq/whName/factUnitName', () => {
      expect(
        mapWarehouseRow({
          WHSeq: 1,
          WHName: 'CPT 자재창고',
          FactUnitName: 'CPT',
          WHKindName: '일반창고',
        }),
      ).toEqual({
        whSeq: 1,
        whName: 'CPT 자재창고',
        factUnitName: 'CPT',
        whKindName: '일반창고',
      });
    });

    it('null 필드는 빈 문자열이 아니라 null 로 유지한다', () => {
      expect(
        mapDeptRow({ BeDeptSeq: 1, BeDeptName: null, IsUse: null }),
      ).toEqual({ deptSeq: 1, deptName: null, isUse: null });
    });
  });
});
