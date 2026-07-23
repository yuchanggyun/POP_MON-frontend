import * as sql from 'mssql';
import { SvcShipmentTcRepository } from './shipment-tc.repository';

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

function inputByName(request: ReturnType<typeof mockRequest>) {
  const calls = (request.input as jest.Mock).mock.calls as [
    string,
    unknown,
    unknown,
  ][];
  return Object.fromEntries(calls.map(([name, , value]) => [name, value]));
}

describe('SvcShipmentTcRepository', () => {
  beforeEach(() => {
    (sql.NVarChar as unknown as jest.Mock).mockClear();
  });

  it('EVDM_SSLInvoiceItemInfoQuery2를 8-파라미터 계약으로 EXEC하고 recordset을 그대로 반환한다', async () => {
    const rows = [{ InvoiceSeq: 1, InvoiceNo: 'IV0001' }];
    const { mssql, request } = mockMssql(rows);
    const repo = new SvcShipmentTcRepository(mssql as never);

    const result = await repo.query({
      invoiceDateFr: '20260601',
      invoiceDateTo: '20260701',
      serialNo: 'A100',
      itemNo: 'ITM-01',
      custNo: 'CUST01',
      isDelvCfm: '1',
      userSeq: '603',
    });

    expect(result).toBe(rows);
    expect(mssql.request).toHaveBeenCalledTimes(1);
    expect((request.execute as jest.Mock).mock.calls[0][0]).toBe(
      'EVDM_SSLInvoiceItemInfoQuery2',
    );

    const byName = inputByName(request);
    expect(byName.PgmSeq).toBe(2003324);
    expect(byName.ServiceSeq).toBe(2000155);
    expect(byName.xmlFlags).toBe(2);
    expect(byName.CompanySeq).toBe(1);
    expect(byName.UserSeq).toBe(603);

    const xml = byName.xmlDocument as string;
    expect(xml).toContain('<InvoiceDateFr>20260601</InvoiceDateFr>');
    expect(xml).toContain('<InvoiceDateTo>20260701</InvoiceDateTo>');
    expect(xml).toContain('<SerialNo>A100</SerialNo>');
    expect(xml).toContain('<ItemNo>ITM-01</ItemNo>');
    expect(xml).toContain('<CustNo>CUST01</CustNo>');
    expect(xml).toContain('<IsDelvCfm>1</IsDelvCfm>');
    // OPENXML WITH 절 31개 필드 전부 봉투에 존재해야 함 (미지정분은 기본값)
    expect(xml).toContain('<BizUnit>0</BizUnit>');
    expect(xml).toContain('<DVPlaceSeq>0</DVPlaceSeq>');
  });

  it('XML 특수문자를 이스케이프한다 (SP 파싱 오류 방지)', async () => {
    const { mssql, request } = mockMssql([]);
    const repo = new SvcShipmentTcRepository(mssql as never);

    await repo.query({ custNo: 'A&B<C>"D\'' });

    const xml = inputByName(request).xmlDocument as string;
    expect(xml).toContain('A&amp;B&lt;C&gt;&quot;D&apos;');
    expect(xml).not.toContain('A&B<C>');
  });

  it('userSeq 미지정 시 0으로 기본값 처리한다', async () => {
    const { mssql, request } = mockMssql([]);
    const repo = new SvcShipmentTcRepository(mssql as never);

    await repo.query({});

    expect(inputByName(request).UserSeq).toBe(0);
  });
});
