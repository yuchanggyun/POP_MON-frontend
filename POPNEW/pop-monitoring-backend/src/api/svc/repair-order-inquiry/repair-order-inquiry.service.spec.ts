import { BadRequestException } from '@nestjs/common';
import { SvcRepairOrderInquiryService } from './repair-order-inquiry.service';
import {
  RepairOrderInquiryFilter,
  RepairOrderRow,
  SvcRepairOrderInquiryRepository,
} from './repair-order-inquiry.repository';

const row = (over: Partial<RepairOrderRow> = {}): RepairOrderRow =>
  ({
    WorkOrderSeq: 1,
    RecvSeq: 10,
    RecvNo: 'RN001',
    LotNo: 'L1',
    ItemClassName: 'L1',
    SerialNo: 'S1',
    WorkOrderDate: '20260701',
    EmpSeq: 0,
    EmpName: '',
    DeptSeq: 0,
    DeptName: '',
    ItemSeq: 0,
    ItemNo: '',
    ItemName: '',
    LaborCost: 0,
    IsFinish: '0',
    FinishDate: '',
    ChargeType: 0,
    CustSeq: 0,
    CustName: '',
    WorkOrder: '',
    Remark: '',
    BizUnit: 0,
    BizUnitName: '',
    PJTSeq: 0,
    PJTNo: '',
    DelvSeq: 0,
    DelvNo: '',
    DelvEmpSeq: 0,
    DelvEmpName: '',
    DelvDeptSeq: 0,
    DelvDeptName: '',
    CustNo: '',
    CCtrSeq: 0,
    UMCCtrKind: 0,
    UMCCtrKindName: '',
    CCtrName: '',
    CostType: 0,
    CostTypeName: '',
    RecvName: '',
    ...over,
  }) as RepairOrderRow;

const repoWith = (rows: RepairOrderRow[]) =>
  ({
    query: jest.fn().mockResolvedValue(rows),
  }) as unknown as SvcRepairOrderInquiryRepository;

describe('SvcRepairOrderInquiryService', () => {
  it('list: 쿼리스트링을 필터 타입으로 변환해 repository에 전달 (YYYY-MM-DD → YYYYMMDD, 숫자 파싱)', async () => {
    const repo = repoWith([]);
    const svc = new SvcRepairOrderInquiryService(repo);
    await svc.list({
      frDate: '2026-07-01',
      toDate: '2026-07-31',
      custSeq: '123',
      itemNo: ' IT-1 ',
      recvNo: 'RN',
      bizUnit: '2',
      workOrderDateFr: '2026-07-01',
      workOrderDateTo: '2026-07-31',
      chargeType: '1',
      itemSeq: '55',
      costType: '2',
      lotNo: 'L',
      userSeq: '603',
    });
    expect(repo.query).toHaveBeenCalledWith({
      frDate: '20260701',
      toDate: '20260731',
      custSeq: 123,
      itemNo: 'IT-1',
      recvNo: 'RN',
      bizUnit: 2,
      workOrderDateFr: '20260701',
      workOrderDateTo: '20260731',
      chargeType: 1,
      itemSeq: 55,
      costType: 2,
      lotNo: 'L',
      userSeq: 603,
    } as RepairOrderInquiryFilter);
  });

  it('list: 빈 쿼리(무필터)는 완료일자(frDate/toDate)를 최근 90일로 강제, 나머지는 기본값(문자열 빈값/숫자 0)', async () => {
    const repo = repoWith([]);
    const svc = new SvcRepairOrderInquiryService(repo);
    await svc.list({});
    const call = (repo.query as jest.Mock).mock.calls[0][0] as RepairOrderInquiryFilter;
    expect(call).toMatchObject({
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
    });
    expect(call.frDate).toMatch(/^\d{8}$/);
    expect(call.toDate).toMatch(/^\d{8}$/);
  });

  it('list: 무필터 가드 — 검색조건(예: recvNo)이 있으면 frDate/toDate를 임의로 채우지 않음', async () => {
    const repo = repoWith([]);
    const svc = new SvcRepairOrderInquiryService(repo);
    await svc.list({ recvNo: 'RN001' });
    const call = (repo.query as jest.Mock).mock.calls[0][0] as RepairOrderInquiryFilter;
    expect(call.frDate).toBe('');
    expect(call.toDate).toBe('');
  });

  it('list: total은 repository가 반환한 행 수, rows는 그대로 통과', async () => {
    const repo = repoWith([row({ WorkOrderSeq: 1 }), row({ WorkOrderSeq: 2 })]);
    const svc = new SvcRepairOrderInquiryService(repo);
    const result = await svc.list({});
    expect(result.total).toBe(2);
    expect(result.rows).toHaveLength(2);
  });

  // FIX2(svcw-query-fix): repository가 전용 풀의 ETIMEOUT(mssql RequestError, code='ETIMEOUT')을
  // 던지면 500으로 흘려 전역 필터가 message를 마스킹하지 않도록 4xx(BadRequestException)로 변환한다.
  it('list: repository가 ETIMEOUT을 던지면 BadRequestException(4xx)으로 변환한다 (500 마스킹 방지)', async () => {
    const timeoutErr = Object.assign(
      new Error('Timeout: Request failed to complete in 120000ms'),
      { code: 'ETIMEOUT' },
    );
    const repo = {
      query: jest.fn().mockRejectedValue(timeoutErr),
    } as unknown as SvcRepairOrderInquiryRepository;
    const svc = new SvcRepairOrderInquiryService(repo);

    await expect(svc.list({})).rejects.toBeInstanceOf(BadRequestException);
  });

  it('list: repository가 그 외 오류를 던지면 그대로 전파한다', async () => {
    const repo = {
      query: jest.fn().mockRejectedValue(new Error('boom')),
    } as unknown as SvcRepairOrderInquiryRepository;
    const svc = new SvcRepairOrderInquiryService(repo);

    await expect(svc.list({})).rejects.toThrow('boom');
  });
});
