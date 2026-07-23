import * as sql from 'mssql';
import { SvcPartsUsageRepository } from './parts-usage.repository';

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
  const mssql = { request: jest.fn(() => request) };
  return { mssql, request };
}

function inputByName(request: ReturnType<typeof mockRequest>) {
  return Object.fromEntries(
    (request.input as jest.Mock).mock.calls.map(
      ([name, , value]: [string, unknown, unknown]) => [name, value],
    ),
  );
}

describe('SvcPartsUsageRepository', () => {
  beforeEach(() => {
    (sql.NVarChar as unknown as jest.Mock).mockClear();
  });

  it('SP EVDM_SSIASCustProcItemListQuery를 8-파라미터 표준 시그니처로 실행한다', async () => {
    const { mssql, request } = mockMssql([{ ItemNo: 'ABC-001', Qty: 3 }]);
    const repo = new SvcPartsUsageRepository(mssql as never);

    const rows = await repo.query({});

    expect(request.execute).toHaveBeenCalledWith(
      'EVDM_SSIASCustProcItemListQuery',
    );
    const byName = inputByName(request);
    expect(byName.xmlFlags).toBe(2);
    expect(byName.ServiceSeq).toBe(2002863);
    expect(byName.WorkingTag).toBe('');
    expect(byName.CompanySeq).toBe(1);
    expect(byName.LanguageSeq).toBe(1);
    expect(byName.UserSeq).toBe(0);
    expect(byName.PgmSeq).toBe(2003384);
    expect(rows).toEqual([{ ItemNo: 'ABC-001', Qty: 3 }]);
  });

  it('검색조건을 DataBlock1 XML로 조립한다', async () => {
    const { mssql, request } = mockMssql([]);
    const repo = new SvcPartsUsageRepository(mssql as never);

    await repo.query({
      recvDateFr: '20260101',
      recvDateTo: '20260131',
      custSeq: '500',
      itemNo: 'ABC',
    });

    const byName = inputByName(request);
    const xml = byName.xmlDocument as string;
    expect(xml).toContain('<RecvDateFr>20260101</RecvDateFr>');
    expect(xml).toContain('<RecvDateTo>20260131</RecvDateTo>');
    expect(xml).toContain('<CustSeq>500</CustSeq>');
    expect(xml).toContain('<ItemNo>ABC</ItemNo>');
  });

  it('XML 특수문자를 이스케이프한다 (인젝션/파싱오류 방지)', async () => {
    const { mssql, request } = mockMssql([]);
    const repo = new SvcPartsUsageRepository(mssql as never);

    await repo.query({ itemNo: `A&B<C>"'` });

    const byName = inputByName(request);
    const xml = byName.xmlDocument as string;
    expect(xml).toContain('A&amp;B&lt;C&gt;&quot;&apos;');
    expect(xml).not.toContain('A&B<C>"\'');
  });

  it('recordset이 비어있으면 빈 배열을 반환한다', async () => {
    const { mssql } = mockMssql(undefined as never);
    const repo = new SvcPartsUsageRepository(mssql as never);

    const rows = await repo.query({});

    expect(rows).toEqual([]);
  });
});
