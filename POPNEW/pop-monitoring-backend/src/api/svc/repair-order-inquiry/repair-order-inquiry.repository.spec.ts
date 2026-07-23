import { SvcRepairOrderInquiryRepository } from './repair-order-inquiry.repository';

jest.mock('mssql', () => ({
  Int: 'Int',
  NVarChar: jest.fn((n: number) => `NVarChar(${n})`),
  MAX: 'MAX',
}));

function mockRequest(recordset: unknown[] = []) {
  return {
    input: jest.fn().mockReturnThis(),
    execute: jest.fn().mockResolvedValue({ recordset }),
  };
}

function mockMssql(recordset: unknown[] = []) {
  const request = mockRequest(recordset);
  const mssql = { request: jest.fn(() => request), getPool: jest.fn() };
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

  it('query: evdm_SSIASCustWorkOrderListQuery를 EXEC한다', async () => {
    const { mssql, request } = mockMssql([]);
    const repo = new SvcRepairOrderInquiryRepository(mssql as never);

    await repo.query(baseFilter);

    expect((request.execute as jest.Mock).mock.calls[0][0]).toBe(
      'evdm_SSIASCustWorkOrderListQuery',
    );
  });
});
