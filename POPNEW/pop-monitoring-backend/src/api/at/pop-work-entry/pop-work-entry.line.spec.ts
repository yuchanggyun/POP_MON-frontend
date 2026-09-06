// 라인 전용 페이지 — `line` 파라미터가 부서·구역 출처를 서버 상수에서 확정하는지 (스펙 §3.2)
// 스펙: docs/superpowers/specs/2026-09-05-pop-work-entry-line-pages-design.md
import { PopWorkEntryProcRepository } from './pop-work-entry.proc.repository';

type Req = {
  input: jest.Mock;
  execute: jest.Mock;
  query: jest.Mock;
};

/**
 * overrides.executeResults[i]/queryResults[i] — i번째로 생성된 request()의 execute()/query()
 * 기본 반환값을 지정한다(인덱스는 mssql.request() 호출 순서). 지정 없으면 기존 기본값을 쓴다 —
 * 그래서 이 헬퍼를 쓰는 기존 테스트는 전부 변경 없이 그대로 통과한다.
 */
function makeRepo(overrides?: {
  executeResults?: unknown[];
  queryResults?: unknown[];
}) {
  const requests: Req[] = [];
  let reqIndex = 0;
  const mssql = {
    request: jest.fn(() => {
      const idx = reqIndex++;
      const defaultExecute = {
        recordset: [{ ProcLocSeq: 1 }],
        recordsets: [[{ ProcLocSeq: 1 }]],
      };
      const defaultQuery = {
        recordset: [{ DeptSeq: 852, EmpSeq: 1, EmpName: 'x(01)' }],
      };
      const r: Req = {
        input: jest.fn(),
        execute: jest
          .fn()
          .mockResolvedValue(overrides?.executeResults?.[idx] ?? defaultExecute),
        query: jest
          .fn()
          .mockResolvedValue(overrides?.queryResults?.[idx] ?? defaultQuery),
      };
      r.input.mockReturnValue(r);
      requests.push(r);
      return r;
    }),
  };
  const config = { get: jest.fn() };
  const logger = {
    setContext: jest.fn(),
    debug: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    info: jest.fn(),
  };
  const repo = new PopWorkEntryProcRepository(
    mssql as never,
    config as never,
    logger as never,
  );
  return { repo, requests };
}

const xmlOf = (r: Req): string =>
  r.input.mock.calls.find((c) => c[0] === 'xmlDocument')?.[2] as string;

describe('PopWorkEntryProcRepository — line', () => {
  it('workers: line=cp-fab 이면 852만 인라인하고 factUnit은 무시한다', async () => {
    const { repo, requests } = makeRepo();
    await repo.fetchWorkers({ factUnit: 4, line: 'cp-fab' });
    const sqlText = requests[0].query.mock.calls[0][0] as string;
    expect(sqlText).toMatch(/DeptSeq IN \(852\)/);
    expect(sqlText).not.toMatch(/941/);
  });

  it('workers: line=fe 이면 20, 949', async () => {
    const { repo, requests } = makeRepo();
    await repo.fetchWorkers({ line: 'fe' });
    expect(requests[0].query.mock.calls[0][0]).toMatch(/DeptSeq IN \(20, 949\)/);
  });

  it('workers: line 없으면 기존 사업장 매핑(factUnit=2 → 19, 852)', async () => {
    const { repo, requests } = makeRepo();
    await repo.fetchWorkers({ factUnit: 2 });
    expect(requests[0].query.mock.calls[0][0]).toMatch(/DeptSeq IN \(19, 852\)/);
  });

  it('zones: line=rd 는 SP를 부르지 않고 위치 테이블을 factUnit=6으로 조회한다', async () => {
    const { repo, requests } = makeRepo();
    await repo.fetchZones({ factUnit: 4, line: 'rd' });
    expect(requests[0].execute).not.toHaveBeenCalled();
    const sqlText = requests[0].query.mock.calls[0][0] as string;
    expect(sqlText).toMatch(/EVDM_TPDPOPLocation/);
    expect(requests[0].input).toHaveBeenCalledWith('factUnit', expect.anything(), 6);
  });

  // 결함1 (2026-09-06 실측) — 97~103은 단말 매핑이 0건이라 cp-fab을 'location'으로 전환,
  // 이름에 '제관' 포함 구역만 채택한다. sp.util.ts POP_LINE_PROFILES 주석 참고.
  it('zones: line=cp-fab 는 이제 위치 테이블(location)을 factUnit=2로 조회하고 "제관" 포함 구역만 남긴다', async () => {
    const { repo, requests } = makeRepo({
      queryResults: [
        {
          recordset: [
            { FactUnit: 2, FactUnitName: 'CP', ShopCode: 0, Shop: '', ProcLocSeq: 10, ProcLocName: 'CP_조립1' },
            { FactUnit: 2, FactUnitName: 'CP', ShopCode: 0, Shop: '', ProcLocSeq: 96, ProcLocName: 'CP_BP_제관' },
            { FactUnit: 2, FactUnitName: 'CP', ShopCode: 0, Shop: '', ProcLocSeq: 97, ProcLocName: 'CP_붐제관_로봇용접' },
          ],
        },
      ],
    });
    const rows = await repo.fetchZones({ factUnit: 4, line: 'cp-fab' });
    expect(requests[0].execute).not.toHaveBeenCalled();
    expect(requests[0].query.mock.calls[0][0]).toMatch(/EVDM_TPDPOPLocation/);
    expect(requests[0].input).toHaveBeenCalledWith('factUnit', expect.anything(), 2);
    expect(rows.map((r) => r.ProcLocSeq)).toEqual([96, 97]);
  });

  it('zones: line=cp-assy 는 기존 terminal 경로를 유지하되 "제관" 포함 구역은 제외한다', async () => {
    const { repo, requests } = makeRepo({
      executeResults: [
        {
          recordset: [
            { FactUnit: 2, FactUnitName: 'CP', ShopCode: 1, Shop: '조립동', ProcLocSeq: 10, ProcLocName: 'CP_조립1' },
            { FactUnit: 2, FactUnitName: 'CP', ShopCode: 1, Shop: '조립동', ProcLocSeq: 96, ProcLocName: 'CP_BP_제관' },
            { FactUnit: 2, FactUnitName: 'CP', ShopCode: 2, Shop: '붐조립', ProcLocSeq: 50, ProcLocName: 'CP_붐조립' },
          ],
          recordsets: [[]],
        },
      ],
    });
    const rows = await repo.fetchZones({ factUnit: 4, line: 'cp-assy' });
    expect(requests[0].execute).toHaveBeenCalledWith('evdm_SPDPOPDailyWorkProcLocAllQuery');
    expect(xmlOf(requests[0])).toContain('<FactUnit>2</FactUnit>');
    expect(rows.map((r) => r.ProcLocSeq)).toEqual([10, 50]);
  });

  it('zones: line 없으면 기존 경로(factUnit 그대로)', async () => {
    const { repo, requests } = makeRepo();
    await repo.fetchZones({ factUnit: 3 });
    expect(xmlOf(requests[0])).toContain('<FactUnit>3</FactUnit>');
  });

  it('미등재 line 은 예외', async () => {
    const { repo } = makeRepo();
    await expect(repo.fetchWorkers({ line: 'zz' as never })).rejects.toThrow(/unknown line/);
  });
});

// 결함2 (2026-09-06 실측) — evdm_SPDPOPDailyWorkModelSerialQuery가 '중단'을 '공정이상'으로
// 승격한다. 처음엔 line 지정 조회에만 실제 ProcErrorYN=1 존재 여부(HasProcError)를 덧붙였으나,
// 같은 날 사용자 지시로 통합 페이지(/pop/work-entry)·발주 페이지(/pop/order-entry)까지
// 확대했다 — line 지정 여부와 무관하게 항상 덧붙인다.
describe('PopWorkEntryProcRepository — fetchPlans HasProcError (결함2)', () => {
  it('line 지정 시: 실제 ProcErrorYN=1인 계획만 HasProcError=1, 나머지는 0', async () => {
    const { repo, requests } = makeRepo({
      executeResults: [
        {
          recordset: [
            { ProdPlanSeq: 1001, WorkStatusName: '공정이상' },
            { ProdPlanSeq: 1002, WorkStatusName: '공정이상' },
            { ProdPlanSeq: 1003, WorkStatusName: '작업중' },
          ],
          recordsets: [[]],
        },
      ],
      queryResults: [undefined, { recordset: [{ ProdPlanSeq: 1001 }] }],
    });
    const rows = await repo.fetchPlans({
      factUnit: 2,
      procLocSeq: 96,
      startDate: '20260101',
      endDate: '20261231',
      line: 'cp-fab',
    });
    expect(rows.find((r) => r.ProdPlanSeq === 1001)?.HasProcError).toBe(1);
    expect(rows.find((r) => r.ProdPlanSeq === 1002)?.HasProcError).toBe(0);
    expect(rows.find((r) => r.ProdPlanSeq === 1003)?.HasProcError).toBe(0);
    // N+1 방지 — 계획이 여러 건이어도 집계 쿼리는 한 번만(request()는 execSp 1 + 집계 1 = 2)
    expect(requests).toHaveLength(2);
    // 집계 쿼리는 파라미터화(IN 절 각 값이 개별 바인딩)되어 있어야 한다
    expect(requests[1].input).toHaveBeenCalledWith('p0', expect.anything(), 1001);
    expect(requests[1].input).toHaveBeenCalledWith('p1', expect.anything(), 1002);
    expect(requests[1].input).toHaveBeenCalledWith('p2', expect.anything(), 1003);
  });

  // 2026-09-06 사용자 지시로 반전 — 예전엔 line 미지정 시 HasProcError를 붙이지 않는 것이
  // 정상이었으나, 통합 페이지도 라인 페이지와 동일한 재판정이 필요해져 이제는 붙는 것이 정상이다.
  it('line 미지정(통합 페이지): line 지정 때와 동일하게 HasProcError를 붙인다', async () => {
    const { repo, requests } = makeRepo({
      executeResults: [
        {
          recordset: [
            { ProdPlanSeq: 1001, WorkStatusName: '공정이상' },
            { ProdPlanSeq: 1002, WorkStatusName: '공정이상' },
            { ProdPlanSeq: 1003, WorkStatusName: '작업중' },
          ],
          recordsets: [[]],
        },
      ],
      queryResults: [undefined, { recordset: [{ ProdPlanSeq: 1001 }] }],
    });
    const rows = await repo.fetchPlans({
      factUnit: 4,
      procLocSeq: 36,
      startDate: '20260101',
      endDate: '20261231',
    });
    expect(rows.find((r) => r.ProdPlanSeq === 1001)?.HasProcError).toBe(1);
    expect(rows.find((r) => r.ProdPlanSeq === 1002)?.HasProcError).toBe(0);
    expect(rows.find((r) => r.ProdPlanSeq === 1003)?.HasProcError).toBe(0);
    // line 지정 때와 동일하게 집계 쿼리가 1회 추가된다(execSp 1 + 집계 1 = 2)
    expect(requests).toHaveLength(2);
    expect(requests[1].input).toHaveBeenCalledWith('procLocSeq', expect.anything(), 36);
  });

  it('line 지정이어도 계획이 0건이면 집계 쿼리를 생략한다', async () => {
    const { repo, requests } = makeRepo({
      executeResults: [{ recordset: [], recordsets: [[]] }],
    });
    const rows = await repo.fetchPlans({
      factUnit: 2,
      procLocSeq: 96,
      startDate: '20260101',
      endDate: '20261231',
      line: 'cp-fab',
    });
    expect(rows).toEqual([]);
    expect(requests).toHaveLength(1);
  });
});

// 결함2 후속 교정(2026-09-06) — 오류 집계 범위가 SP 와 같아야 한다.
// SP(#ProcStatus)는 A.ProcLocSeq = @ProcLocSeq 로 선택 구역의 공정만 보고,
// 공정마다 OUTER APPLY TOP 1 WorkSeq 하나만 본다. 구역 조건을 빼면 다른 구역에서 난
// 이상이 이 구역 계획에 묻어난다 — 실측: FE 진짜 공정이상 1건(ProdPlanSeq 551163)이
// 구역 28(FE_사다리 사다리제관)에서 났는데 그 계획이 28개 구역에 걸쳐 있어
// 구역 2(FE_아웃트리거)에서도 공정이상으로 표시됐다.
describe('PopWorkEntryProcRepository — HasProcError 집계 범위 (구역 한정)', () => {
  it('집계 쿼리가 선택 구역(procLocSeq)으로 한정되고 공정키 3종으로 Work 를 잇는다', async () => {
    const { repo, requests } = makeRepo();
    await repo.fetchPlans({
      factUnit: 3,
      procLocSeq: 2,
      startDate: '20260101',
      endDate: '20261231',
      line: 'fe',
    } as never);
    // 0번째는 SP 실행, 1번째가 오류 집계 쿼리
    const agg = requests[1];
    const sqlText = agg.query.mock.calls[0][0] as string;
    expect(sqlText).toMatch(/P\.ProcLocSeq\s*=\s*@procLocSeq/);
    expect(agg.input).toHaveBeenCalledWith('procLocSeq', expect.anything(), 2);
    // SP 와 동일하게 계획-공정 키 3종으로 잇고, 공정당 첫 WorkSeq 하나만 본다
    expect(sqlText).toMatch(/ProcTypeSeq\s*=\s*P\.ProcTypeSeq/);
    expect(sqlText).toMatch(/ProcSeq\s*=\s*P\.ProcSeq/);
    expect(sqlText).toMatch(/TOP 1 WorkSeq/);
    expect(sqlText).toMatch(/ORDER BY WorkSeq/);
    expect(sqlText).toMatch(/ProcErrorYN\s*=\s*'1'/);
  });
});
