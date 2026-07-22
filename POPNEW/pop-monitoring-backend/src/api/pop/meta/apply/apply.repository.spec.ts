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
