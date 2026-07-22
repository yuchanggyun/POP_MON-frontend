import * as sql from 'mssql';
import { ApplyRepository } from './apply.repository';

// I-2 회귀 테스트 — DELETE의 시작 레이스 봉쇄용 NOT EXISTS(DailyWork) 절 확인.
// 영향행수 불일치 시 롤백 경로는 apply.service.spec.ts
// 'DELETE 영향 행수가 기대와 다르면 롤백(커밋 금지)'에서 이미 검증됨(참조).

jest.mock('mssql', () => ({
  Transaction: jest.fn(),
  Request: jest.fn(),
  Int: 'Int',
  NChar: jest.fn((n: number) => `NChar(${n})`),
  NVarChar: jest.fn((n: number) => `NVarChar(${n})`),
}));

function mockRequest(rowsAffected: number[] = [2]) {
  return {
    input: jest.fn().mockReturnThis(),
    query: jest.fn().mockResolvedValue({ recordset: [], rowsAffected }),
  };
}

function mockMssql() {
  return { request: jest.fn(), getPool: jest.fn() };
}

describe('ApplyRepository.deletePlanRows', () => {
  beforeEach(() => {
    (sql.Request as unknown as jest.Mock).mockReset();
  });

  it('DELETE가 4열 PK 조건 + NOT EXISTS(EVDM_TPDPOPDailyWork) 시작 레이스 가드를 포함한다', async () => {
    const request = mockRequest([2]);
    (sql.Request as unknown as jest.Mock).mockImplementation(() => request);
    const repo = new ApplyRepository(mockMssql() as never);
    const tx = {} as sql.Transaction;

    const affected = await repo.deletePlanRows(tx, 10, 100, [2, 3]);

    expect(affected).toBe(2);
    expect(sql.Request).toHaveBeenCalledWith(tx);
    const sqlText = (request.query as jest.Mock).mock.calls[0][0] as string;

    // 기존 4열 PK 조건(CompanySeq/PoPProcSeq/ProdPlanSeq/PoPProcSerl IN 목록) 보존
    expect(sqlText).toContain('P.CompanySeq = @CompanySeq');
    expect(sqlText).toContain('P.PoPProcSeq = @PoPProcSeq');
    expect(sqlText).toContain('P.ProdPlanSeq = @ProdPlanSeq');
    expect(sqlText).toContain('P.PoPProcSerl IN (@Serl0,@Serl1)');

    // 신규: NOT EXISTS(DailyWork) 4키 상관 조인 — loadPlanSteps의 Started 판정과 동일 4키
    expect(sqlText).toMatch(/NOT EXISTS[\s\S]*EVDM_TPDPOPDailyWork/);
    expect(sqlText).toContain('W.CompanySeq = P.CompanySeq');
    expect(sqlText).toContain('W.ProdPlanSeq = P.ProdPlanSeq');
    expect(sqlText).toContain('W.PoPProcSeq = P.PoPProcSeq');
    expect(sqlText).toContain('W.ProcTypeSeq = P.ProcTypeSeq');
    expect(sqlText).toContain('W.ProcSeq = P.ProcSeq');
  });

  it('빈 Serl 목록이면 쿼리 실행 없이 0을 반환한다', async () => {
    const repo = new ApplyRepository(mockMssql() as never);
    const tx = {} as sql.Transaction;

    const affected = await repo.deletePlanRows(tx, 10, 100, []);

    expect(affected).toBe(0);
    expect(sql.Request).not.toHaveBeenCalled();
  });
});

// H-3(리뷰): 단일-템플릿 판정(COUNT DISTINCT)과 from-후보 TemplateSeq(MIN)는 전체 스텝이 아니라
// 미시작(Started=0) 스텝만 대상으로 해야 한다 — 그래야 부분 재적용(keep=옛 TemplateSeq +
// 신규 미시작=새 TemplateSeq 혼재) 이후에도 그 계획이 targets 목록에서 사라지지 않는다.
describe('ApplyRepository.loadTargets — H-3: 미시작 스텝 기준 단일-템플릿 판정', () => {
  it('SQL이 Started=0 스텝만으로 COUNT(DISTINCT TemplateSeq)=1 및 TemplateSeq(MIN)를 계산한다', async () => {
    const request = {
      input: jest.fn().mockReturnThis(),
      query: jest.fn().mockResolvedValue({ recordset: [] }),
    };
    const mssql = { request: jest.fn().mockReturnValue(request), getPool: jest.fn() };
    const repo = new ApplyRepository(mssql as never);

    await repo.loadTargets();

    const sqlText = (request.query as jest.Mock).mock.calls[0][0] as string;

    // 단일-템플릿 판정이 Started=0 조건부(CASE WHEN)로 걸려있어야 한다(전체 행 COUNT(DISTINCT)가 아님).
    expect(sqlText).toMatch(
      /COUNT\(DISTINCT CASE WHEN s\.Started = 0 THEN s\.TemplateSeq END\)\s*=\s*1/,
    );
    // from-후보 TemplateSeq도 동일하게 미시작 스텝 기준(MIN + CASE WHEN)이어야 한다.
    expect(sqlText).toMatch(
      /MIN\(CASE WHEN s\.Started = 0 THEN s\.TemplateSeq END\) AS TemplateSeq/,
    );
    // 기존 조건(≥1건 미시작 스텝) 및 활성(A) 최신버전 조인은 그대로 보존.
    expect(sqlText).toContain('SUM(s.Started) < COUNT(*)');
    expect(sqlText).toMatch(/JOIN EVDM_TPDPOPTemplateVer NV/);
    expect(sqlText).toContain("RTRIM(NV.Status) = 'A'");
  });
});
