// 라인 전용 페이지 — `line` 파라미터가 부서·구역 출처를 서버 상수에서 확정하는지 (스펙 §3.2)
// 스펙: docs/superpowers/specs/2026-09-05-pop-work-entry-line-pages-design.md
import { PopWorkEntryProcRepository } from './pop-work-entry.proc.repository';

type Req = {
  input: jest.Mock;
  execute: jest.Mock;
  query: jest.Mock;
};

function makeRepo() {
  const requests: Req[] = [];
  const mssql = {
    request: jest.fn(() => {
      const r: Req = {
        input: jest.fn(),
        execute: jest.fn().mockResolvedValue({
          recordset: [{ ProcLocSeq: 1 }],
          recordsets: [[{ ProcLocSeq: 1 }]],
        }),
        query: jest
          .fn()
          .mockResolvedValue({ recordset: [{ DeptSeq: 852, EmpSeq: 1, EmpName: 'x(01)' }] }),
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

  it('zones: line=cp-fab 는 SP를 FactUnit=2로 부른다', async () => {
    const { repo, requests } = makeRepo();
    await repo.fetchZones({ factUnit: 4, line: 'cp-fab' });
    expect(requests[0].execute).toHaveBeenCalledWith('evdm_SPDPOPDailyWorkProcLocAllQuery');
    expect(xmlOf(requests[0])).toContain('<FactUnit>2</FactUnit>');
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
