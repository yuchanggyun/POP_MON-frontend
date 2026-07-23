import { SvcProcessCostInquiryService } from './process-cost-inquiry.service';
import { RawProcessCostRow } from './process-cost-inquiry.repository';

function row(overrides: Partial<RawProcessCostRow> = {}): RawProcessCostRow {
  return {
    ProcSeq: 1,
    ProcNo: 'AS-0001',
    ProcDate: '20260701',
    RecvNo: 'RV-0001',
    BizUnit: 1,
    BizUnitName: '본사',
    CustSeq: 10,
    CustName: '테스트거래처',
    ItemSeq: 100,
    ItemName: '테스트품목',
    ItemNo: 'ITM-001',
    UnitSeq: 1,
    UnitName: 'EA',
    Qty: 2,
    Price: 1000,
    CurAmt: 2000,
    CurVat: 200,
    TotalAmt: 2200,
    DomAmt: 2000,
    DomVAT: 200,
    DomTotalAmt: 2200,
    UMCostType: 1,
    UMCostTypeName: '무상',
    SMChargeType: 1,
    SMChargeTypeName: '회사부담',
    OutType: 1,
    OutTypeName: '출고',
    IsInclusedVAT: '0',
    EmpSeq: 5,
    EmpName: '홍길동',
    DeptSeq: 3,
    DeptName: '서비스팀',
    SerialNo: 'SN-1',
    LotNo: '',
    SuffName: '',
    ASState: 1,
    ProgressNo: 0,
    ProgressStatus: '진행없음',
    CfmStatus: '미상신',
    ...overrides,
  };
}

describe('SvcProcessCostInquiryService', () => {
  it('레포지토리 행을 total/rows로 매핑하고, 필터를 정규화해 레포지토리에 전달한다', async () => {
    const rows = [row(), row({ ProcSeq: 2, ProcNo: 'AS-0002' })];
    const query = jest.fn().mockResolvedValue(rows);
    const repo = { query } as any;
    const svc = new SvcProcessCostInquiryService(repo);

    const result = await svc.list({
      procDateFr: '20260601',
      procDateTo: '20260701',
      itemNo: 'ITM-001',
    });

    expect(result.total).toBe(2);
    expect(result.rows).toBe(rows);
    expect(query).toHaveBeenCalledTimes(1);
    const filter = query.mock.calls[0][0];
    expect(filter.procDateFr).toBe('20260601');
    expect(filter.procDateTo).toBe('20260701');
    expect(filter.itemNo).toBe('ITM-001');
    expect(filter.procNo).toBe(''); // 미지정 필드는 빈 문자열로 정규화
    expect(filter.custSeq).toBe(0); // 미지정 숫자필드는 0(전체)으로 정규화
  });

  it('일자범위 미지정 시 백엔드가 최근 90일 기본값을 강제한다(무필터 전체스캔 방지)', async () => {
    const query = jest.fn().mockResolvedValue([]);
    const repo = { query } as any;
    const svc = new SvcProcessCostInquiryService(repo);

    const result = await svc.list({});

    expect(result.total).toBe(0);
    const filter = query.mock.calls[0][0];
    expect(filter.procDateFr).toMatch(/^\d{8}$/);
    expect(filter.procDateTo).toMatch(/^\d{8}$/);
    expect(filter.procDateFr < filter.procDateTo || filter.procDateFr === filter.procDateTo).toBe(true);
  });
});
