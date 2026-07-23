import { SvcShipmentService } from './shipment.service';
import { ShipmentQueryDto } from './dto/request';

function make(rows: Record<string, unknown>[]) {
  const repo = { query: jest.fn().mockResolvedValue(rows) };
  return { svc: new SvcShipmentService(repo as never), repo };
}

const baseQuery: ShipmentQueryDto = {
  invoiceDateFr: '20260101',
  invoiceDateTo: '20260131',
} as ShipmentQueryDto;

describe('SvcShipmentService', () => {
  it('빈 결과: total 0, rows []', async () => {
    const { svc, repo } = make([]);
    const r = await svc.list(baseQuery);
    expect(r).toEqual({ total: 0, rows: [] });
    expect(repo.query).toHaveBeenCalledWith(baseQuery);
  });

  it('SP PascalCase 컬럼을 camelCase로 매핑하고 원본도 보존(passthrough)', async () => {
    const raw = {
      InvoiceSeq: 12345,
      InvoiceDate: '2026-01-15',
      InvoiceNo: 'IV-0001',
      CustName: '테스트거래처',
      ItemNo: 'IT-100',
      Qty: 10,
      CurAmt: 100000,
      SerialNo: 'SN-01',
      RecvEmpName: '홍길동', // 미매핑 컬럼 — 원본 그대로 유지되어야 함
    };
    const { svc } = make([raw]);
    const r = await svc.list(baseQuery);
    expect(r.total).toBe(1);
    const row = r.rows[0];
    expect(row.invoiceSeq).toBe(12345);
    expect(row.invoiceDate).toBe('2026-01-15');
    expect(row.invoiceNo).toBe('IV-0001');
    expect(row.custName).toBe('테스트거래처');
    expect(row.itemNo).toBe('IT-100');
    expect(row.qty).toBe(10);
    expect(row.curAmt).toBe(100000);
    expect(row.serialNo).toBe('SN-01');
    // 원본 PascalCase 컬럼 보존 확인 (미매핑 컬럼)
    expect(row.RecvEmpName).toBe('홍길동');
  });

  it('null 컬럼은 매핑 후에도 null 유지', async () => {
    const { svc } = make([{ InvoiceSeq: 1, CustName: null }]);
    const r = await svc.list(baseQuery);
    expect(r.rows[0].custName).toBeNull();
  });
});
