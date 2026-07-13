import {
  agingBucket,
  agingDays,
  assembleDashboard,
  assertProcErrorSpWhitelisted,
  filterByFactUnit,
  ORPHAN_FACT_UNIT,
  RawDeptRow,
  RawErrorRow,
} from './proc-error.util';

/** 실측 계약(23컬럼) 최소 필드의 목 행 생성 */
function errRow(overrides: Partial<RawErrorRow>): RawErrorRow {
  return {
    ProcStopSeq: 1,
    StopType: 2000293001,
    StopTypeName: '설계/품질결함',
    StopDate: '2026-03-26',
    StopTime: '17:53',
    ClosedDate: null,
    ClosedTime: null,
    StopRemark: '용접불량',
    ProcTypeSeq: 267,
    ProcTypeName: 'CP_BP_메인조립',
    ProcSeq: 468,
    ProcName: 'CP_BP_유압시스템조립',
    FactUnit: 2,
    ProdPlanNo: 'CP202602240009',
    ModelSeq: 20014063,
    ModelName: 'CP56CXN',
    SerialNo: '1151',
    EmpSeq: 3316,
    EmpName: '길대현',
    ...overrides,
  };
}

function deptRow(overrides: Partial<RawDeptRow>): RawDeptRow {
  return {
    ProcStopSeq: 1,
    ToDeptSeq: 182,
    DeptName: '차량품질보증팀',
    ProcErrorYN: '0',
    ReceivedDate: null,
    CompletionDueDate: null,
    ClosedDate: null,
    ...overrides,
  };
}

describe('proc-error.util', () => {
  describe('assertProcErrorSpWhitelisted', () => {
    it('조회 SP는 통과한다', () => {
      expect(() =>
        assertProcErrorSpWhitelisted('evdm_SPDPOPProcErrorListQuery'),
      ).not.toThrow();
    });

    it('쓰기 SP(Check/Save)는 차단한다', () => {
      expect(() =>
        assertProcErrorSpWhitelisted('evdm_SPDPOPProcErrorCheck'),
      ).toThrow(/not whitelisted/);
      expect(() =>
        assertProcErrorSpWhitelisted('evdm_SPDPOPProcErrorSave'),
      ).toThrow(/not whitelisted/);
    });
  });

  describe('agingDays / agingBucket', () => {
    const today = new Date(2026, 6, 13); // 2026-07-13 로컬

    it('발생일부터 오늘까지 일수를 센다 (yyyy-mm-dd 입력)', () => {
      expect(agingDays('2026-07-12', today)).toBe(1);
      expect(agingDays('2026-03-26', today)).toBe(109);
    });

    it('비정상 날짜는 null', () => {
      expect(agingDays('', today)).toBeNull();
      expect(agingDays(null, today)).toBeNull();
    });

    it('버킷 경계: 0-29d / 30-89d / 90-179d / 180d+ (실측 정의 동일)', () => {
      expect(agingBucket(0)).toBe('0-29d');
      expect(agingBucket(29)).toBe('0-29d');
      expect(agingBucket(30)).toBe('30-89d');
      expect(agingBucket(89)).toBe('30-89d');
      expect(agingBucket(90)).toBe('90-179d');
      expect(agingBucket(179)).toBe('90-179d');
      expect(agingBucket(180)).toBe('180d+');
    });
  });

  describe('filterByFactUnit', () => {
    const rows = [
      errRow({ ProcStopSeq: 1, FactUnit: 2 }),
      errRow({ ProcStopSeq: 2, FactUnit: 3 }),
      errRow({ ProcStopSeq: 3, FactUnit: null }), // 조인실패 고아
    ];

    it('0/undefined = 전체', () => {
      expect(filterByFactUnit(rows, 0)).toHaveLength(3);
      expect(filterByFactUnit(rows, undefined)).toHaveLength(3);
    });

    it('>0 = 해당 사업장만', () => {
      const r = filterByFactUnit(rows, 2);
      expect(r).toHaveLength(1);
      expect(r[0].ProcStopSeq).toBe(1);
    });

    it('-1(ORPHAN_FACT_UNIT) = FactUnit null 고아만', () => {
      const r = filterByFactUnit(rows, ORPHAN_FACT_UNIT);
      expect(r).toHaveLength(1);
      expect(r[0].ProcStopSeq).toBe(3);
    });
  });

  describe('assembleDashboard', () => {
    const today = new Date(2026, 6, 13);
    const factUnitNames = new Map<number, string>([
      [2, 'CPT'],
      [3, '특장'],
    ]);
    const rows: RawErrorRow[] = [
      errRow({ ProcStopSeq: 10, FactUnit: 2, StopDate: '2026-03-26' }),
      errRow({
        ProcStopSeq: 11,
        FactUnit: 2,
        StopDate: '2025-10-01',
        StopType: 2000293002,
        StopTypeName: '결품',
      }),
      errRow({
        ProcStopSeq: 12,
        FactUnit: null,
        StopDate: '2025-10-15',
        StopType: 2000293003,
        StopTypeName: '기타',
        ClosedDate: '2025-10-20',
      }),
    ];
    const depts: RawDeptRow[] = [
      deptRow({ ProcStopSeq: 10, ToDeptSeq: 182, DeptName: '차량품질보증팀' }),
      deptRow({ ProcStopSeq: 10, ToDeptSeq: 71, DeptName: 'CP개발팀' }),
      deptRow({
        ProcStopSeq: 12,
        ToDeptSeq: 71,
        DeptName: 'CP개발팀',
        ProcErrorYN: '1',
      }),
    ];

    it('summary: 전체/미결/종결/처리율/최장경과/최종발생', () => {
      const d = assembleDashboard(rows, depts, factUnitNames, today);
      expect(d.summary.total).toBe(3);
      expect(d.summary.open).toBe(2); // ClosedDate 있는 12번은 종결
      expect(d.summary.closed).toBe(1);
      expect(d.summary.processRate).toBeCloseTo(1 / 3);
      expect(d.summary.maxAgingDays).toBe(285); // 2025-10-01 → 2026-07-13 (미결만)
      expect(d.summary.lastStopDate).toBe('2026-03-26');
    });

    it('byStopType 는 전체 기준 + openCnt 병기', () => {
      const d = assembleDashboard(rows, depts, factUnitNames, today);
      const quality = d.byStopType.find((s) => s.stopType === 2000293001);
      expect(quality).toEqual({
        stopType: 2000293001,
        name: '설계/품질결함',
        cnt: 1,
        openCnt: 1,
      });
      const etc = d.byStopType.find((s) => s.stopType === 2000293003);
      expect(etc?.openCnt).toBe(0);
    });

    it('factUnits 버킷: 명칭 해석 + 고아는 -1 미연결', () => {
      const d = assembleDashboard(rows, depts, factUnitNames, today);
      expect(d.factUnits).toEqual([
        { factUnit: 2, factUnitName: 'CPT', cnt: 2 },
        { factUnit: ORPHAN_FACT_UNIT, factUnitName: '미연결', cnt: 1 },
      ]);
    });

    it('monthly 는 ym 오름차순 집계', () => {
      const d = assembleDashboard(rows, depts, factUnitNames, today);
      expect(d.monthly).toEqual([
        { ym: '2025-10', cnt: 2 },
        { ym: '2026-03', cnt: 1 },
      ]);
    });

    it('aging 버킷은 미결만 집계한다', () => {
      const d = assembleDashboard(rows, depts, factUnitNames, today);
      const sum = d.aging.reduce((a, b) => a + b.cnt, 0);
      expect(sum).toBe(2);
      expect(d.aging.find((a) => a.bucket === '180d+')?.cnt).toBe(1); // 285d
      expect(d.aging.find((a) => a.bucket === '90-179d')?.cnt).toBe(1); // 109d
    });

    it('byDept 는 부서별 건수/미결수 내림차순', () => {
      const d = assembleDashboard(rows, depts, factUnitNames, today);
      expect(d.byDept[0]).toEqual({
        deptSeq: 71,
        deptName: 'CP개발팀',
        cnt: 2,
        openCnt: 1, // 12번 행은 ProcErrorYN='1' 해제
      });
    });

    it('rows: 부서상태 병합 + agingDays + 미결 우선(경과 내림차순) 정렬', () => {
      const d = assembleDashboard(rows, depts, factUnitNames, today);
      expect(d.rows.map((r) => r.procStopSeq)).toEqual([11, 10, 12]); // 미결(285d, 109d) → 종결
      const first = d.rows.find((r) => r.procStopSeq === 10);
      expect(first?.depts).toHaveLength(2);
      expect(first?.agingDays).toBe(109);
      expect(first?.factUnitName).toBe('CPT');
      const orphan = d.rows.find((r) => r.procStopSeq === 12);
      expect(orphan?.factUnitName).toBe('미연결');
      expect(orphan?.isClosed).toBe(true);
    });

    it('ProcStopSeq 중복은 first-wins dedupe (조인 fan-out 방어)', () => {
      const d = assembleDashboard(
        [
          errRow({ ProcStopSeq: 10, EmpName: 'A' }),
          errRow({ ProcStopSeq: 10, EmpName: 'B' }),
        ],
        [],
        factUnitNames,
        today,
      );
      expect(d.summary.total).toBe(1);
      expect(d.rows[0].empName).toBe('A');
    });
  });
});
