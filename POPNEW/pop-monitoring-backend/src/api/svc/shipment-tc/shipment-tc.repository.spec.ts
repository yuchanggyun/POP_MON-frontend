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

  describe('F2 무필터 가드', () => {
    it('검색조건이 전혀 없으면 InvoiceDateFr/To를 최근 90일로 강제', async () => {
      const { mssql, request } = mockMssql([]);
      const repo = new SvcShipmentTcRepository(mssql as never);

      await repo.query({});

      const xml = inputByName(request).xmlDocument as string;
      const fr = /<InvoiceDateFr>(\d{8})<\/InvoiceDateFr>/.exec(xml)?.[1];
      const to = /<InvoiceDateTo>(\d{8})<\/InvoiceDateTo>/.exec(xml)?.[1];
      expect(fr).toMatch(/^\d{8}$/);
      expect(to).toMatch(/^\d{8}$/);
    });

    it('custNo 등 검색조건이 있으면 InvoiceDateFr/To를 임의로 채우지 않음(원 SP 기본 동작 유지)', async () => {
      const { mssql, request } = mockMssql([]);
      const repo = new SvcShipmentTcRepository(mssql as never);

      await repo.query({ custNo: 'CUST01' });

      const xml = inputByName(request).xmlDocument as string;
      expect(xml).toContain('<InvoiceDateFr></InvoiceDateFr>');
      expect(xml).toContain('<InvoiceDateTo></InvoiceDateTo>');
    });

    it('invoiceDateFr/To를 명시하면 그 값을 그대로 사용(가드 미개입)', async () => {
      const { mssql, request } = mockMssql([]);
      const repo = new SvcShipmentTcRepository(mssql as never);

      await repo.query({ invoiceDateFr: '20260601', invoiceDateTo: '20260701' });

      const xml = inputByName(request).xmlDocument as string;
      expect(xml).toContain('<InvoiceDateFr>20260601</InvoiceDateFr>');
      expect(xml).toContain('<InvoiceDateTo>20260701</InvoiceDateTo>');
    });
  });

  describe('F4 IsDelvCfm 정규화 (죽은 "전체" 필터)', () => {
    it('isDelvCfm 미지정 시 "0"(전체)으로 정규화한다 — SP 실측: "0"=무조건 전체', async () => {
      const { mssql, request } = mockMssql([]);
      const repo = new SvcShipmentTcRepository(mssql as never);

      await repo.query({});

      expect(inputByName(request).xmlDocument as string).toContain('<IsDelvCfm>0</IsDelvCfm>');
    });

    it('isDelvCfm="" (빈 문자열)도 "0"(전체)으로 정규화한다 — 그대로 보내면 SP가 0건 반환하는 함정 값', async () => {
      const { mssql, request } = mockMssql([]);
      const repo = new SvcShipmentTcRepository(mssql as never);

      await repo.query({ isDelvCfm: '' });

      expect(inputByName(request).xmlDocument as string).toContain('<IsDelvCfm>0</IsDelvCfm>');
    });

    it('isDelvCfm="1"은 그대로 전달한다(미확정만) — SP 실측 + sibling shipment DTO 문서와 일치', async () => {
      const { mssql, request } = mockMssql([]);
      const repo = new SvcShipmentTcRepository(mssql as never);

      await repo.query({ isDelvCfm: '1' });

      expect(inputByName(request).xmlDocument as string).toContain('<IsDelvCfm>1</IsDelvCfm>');
    });

    it('isDelvCfm="0"은 그대로 "0"(전체)으로 전달한다', async () => {
      const { mssql, request } = mockMssql([]);
      const repo = new SvcShipmentTcRepository(mssql as never);

      await repo.query({ isDelvCfm: '0' });

      expect(inputByName(request).xmlDocument as string).toContain('<IsDelvCfm>0</IsDelvCfm>');
    });

    it('isDelvCfm에 알 수 없는 값이 오면 안전하게 "0"(전체)으로 정규화한다', async () => {
      const { mssql, request } = mockMssql([]);
      const repo = new SvcShipmentTcRepository(mssql as never);

      await repo.query({ isDelvCfm: 'garbage' });

      expect(inputByName(request).xmlDocument as string).toContain('<IsDelvCfm>0</IsDelvCfm>');
    });
  });
});
