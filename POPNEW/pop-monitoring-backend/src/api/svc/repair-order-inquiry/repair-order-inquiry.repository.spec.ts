import {
  REPAIR_ORDER_INQUIRY_TIMEOUT_MS,
  SvcRepairOrderInquiryRepository,
} from './repair-order-inquiry.repository';

jest.mock('mssql', () => ({
  Int: 'Int',
  NVarChar: jest.fn((n: number) => `NVarChar(${n})`),
  NChar: jest.fn((n: number) => `NChar(${n})`),
  MAX: 'MAX',
}));

function mockRequest(recordset: unknown[] = []) {
  return {
    input: jest.fn().mockReturnThis(),
    query: jest.fn().mockResolvedValue({ recordset }),
  };
}

/**
 * FIX2(svcw-query-fix): repository는 이제 `mssql.request()`가 아니라
 * `mssql.requestWithTimeout(REPAIR_ORDER_INQUIRY_TIMEOUT_MS)`로 요청을 얻는다 —
 * 이 SP 전용의 격리된 커넥션 풀(더 긴 requestTimeout)을 쓰기 위함(mssql.service.ts 참조).
 */
function mockMssql(recordset: unknown[] = []) {
  const request = mockRequest(recordset);
  const mssql = {
    request: jest.fn(() => request),
    requestWithTimeout: jest.fn().mockResolvedValue(request),
    getPool: jest.fn(),
  };
  return { mssql, request };
}

const baseFilter = {
  frDate: '',
  toDate: '',
  custSeq: 0,
  itemNo: '',
  recvNo: '',
  bizUnit: 0,
  workOrderDateFr: '',
  workOrderDateTo: '',
  chargeType: 0,
  itemSeq: 0,
  costType: 0,
  lotNo: '',
  userSeq: 0,
};

describe('SvcRepairOrderInquiryRepository', () => {
  it('query: IsFinish(nchar(2)) 후행 공백을 trim해 반환한다', async () => {
    const rawRows = [
      { WorkOrderSeq: 1, IsFinish: '0 ' },
      { WorkOrderSeq: 2, IsFinish: '1 ' },
    ];
    const { mssql } = mockMssql(rawRows);
    const repo = new SvcRepairOrderInquiryRepository(mssql as never);

    const rows = await repo.query(baseFilter);

    expect(rows[0].IsFinish).toBe('0');
    expect(rows[1].IsFinish).toBe('1');
  });

  it('query: IsFinish가 없는 행은 빈 문자열로 안전 처리한다', async () => {
    const rawRows = [{ WorkOrderSeq: 3 }];
    const { mssql } = mockMssql(rawRows);
    const repo = new SvcRepairOrderInquiryRepository(mssql as never);

    const rows = await repo.query(baseFilter);

    expect(rows[0].IsFinish).toBe('');
  });

  it('query: EXEC(B-1)이 아니라 최적화 포트-SELECT(B-2)를 query로 실행한다 (#DD·#EmpOrd 실체화)', async () => {
    const { mssql, request } = mockMssql([]);
    const repo = new SvcRepairOrderInquiryRepository(mssql as never);

    await repo.query(baseFilter);

    const sqlText = (request.query as jest.Mock).mock.calls[0][0] as string;
    // 두 병목 실체화 + 원 SP 미EXEC 확인
    expect(sqlText).toContain('INTO #DD');
    expect(sqlText).toContain('INTO #EmpOrd');
    expect(sqlText).toContain('FROM EVDM_TSIASCustWorkOder AS A');
    expect(sqlText).not.toContain('evdm_SSIASCustWorkOrderListQuery');
    expect(
      (request as { execute?: unknown }).execute,
    ).toBeUndefined();
  });

  it('query: 파라미터화 바인딩(SQL 인젝션 방지) — 필터 값을 문자열 연결하지 않고 @param으로 전달한다', async () => {
    const { mssql, request } = mockMssql([]);
    const repo = new SvcRepairOrderInquiryRepository(mssql as never);

    await repo.query({ ...baseFilter, recvNo: "x'--", userSeq: 603, custSeq: 42 });

    const names = (request.input as jest.Mock).mock.calls.map(
      (c: unknown[]) => c[0],
    );
    expect(names).toEqual(
      expect.arrayContaining([
        'CompanySeq',
        'UserSeq',
        'FrDate',
        'ToDate',
        'WorkOrderDateFr',
        'WorkOrderDateTo',
        'CustSeq',
        'ItemNo',
        'RecvNo',
        'BizUnit',
        'ChargeType',
        'ItemSeq',
        'LotNo',
      ]),
    );
    const sqlText = (request.query as jest.Mock).mock.calls[0][0] as string;
    expect(sqlText).not.toContain("x'--");
  });

  // FIX2(svcw-query-fix, 근본원인#2): evdm_SSIASCustWorkOrderListQuery는 90~100초대라
  // 전역 30s 풀 타임아웃(MSSQL_REQUEST_TIMEOUT)에 걸려 ETIMEOUT→500이 발생했다(백엔드 로그 확정).
  // ⚠실DB 재현(2026-07-28)으로 확인: 애플리케이션 레이어 Promise.race는 tedious 내부
  // requestTimeout(커넥션 생성 시 고정, 실측 30024ms 절단)을 절대 늘릴 수 없다 — 유일한 안전한
  // 우회는 이 SP 전용의 격리된 별도 풀(mssql.requestWithTimeout)에 더 긴 requestTimeout을 주는 것.
  it('query: 120000ms로 격리된 전용 풀에서 request를 얻는다 (mssql.requestWithTimeout, 공용 풀 30s 영향 없음)', async () => {
    const { mssql } = mockMssql([]);
    const repo = new SvcRepairOrderInquiryRepository(mssql as never);

    await repo.query(baseFilter);

    expect(mssql.requestWithTimeout).toHaveBeenCalledWith(
      REPAIR_ORDER_INQUIRY_TIMEOUT_MS,
    );
    expect(mssql.request).not.toHaveBeenCalled();
  });

  it('query: 타임아웃 상수는 120000ms (SVC_REPAIR_ORDER_INQUIRY_TIMEOUT_MS 미설정 시 기본값)', () => {
    expect(REPAIR_ORDER_INQUIRY_TIMEOUT_MS).toBe(120_000);
  });

  it('query: 전용 풀의 SP 실행이 ETIMEOUT으로 실패하면 그대로 전파한다 (service가 4xx로 변환)', async () => {
    const timeoutErr = Object.assign(new Error('Timeout: Request failed to complete in 120000ms'), {
      code: 'ETIMEOUT',
    });
    const request = {
      input: jest.fn().mockReturnThis(),
      query: jest.fn().mockRejectedValue(timeoutErr),
    };
    const mssql = {
      request: jest.fn(() => request),
      requestWithTimeout: jest.fn().mockResolvedValue(request),
      getPool: jest.fn(),
    };
    const repo = new SvcRepairOrderInquiryRepository(mssql as never);

    await expect(repo.query(baseFilter)).rejects.toMatchObject({
      code: 'ETIMEOUT',
    });
  });
});
