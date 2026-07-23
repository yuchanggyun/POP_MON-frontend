import { SvcRepairResultInquiryService } from './repair-result-inquiry.service';
import {
  RepairResultInquiryRow,
  SvcRepairResultInquiryRepository,
} from './repair-result-inquiry.repository';

const row = (over: Partial<RepairResultInquiryRow> = {}): RepairResultInquiryRow => ({
  workProgressSeq: 1,
  workOrderSeq: 1,
  recvSeq: 40860,
  recvNo: 'AS201301020004',
  workOrderDate: '20260101',
  empSeq: 10,
  empName: '홍길동',
  itemSeq: 100,
  itemNo: 'RHQ730',
  itemName: '테스트품목',
  laborCost: 0,
  isFinish: '1',
  finishDate: '20260105',
  chargeType: 0,
  custSeq: 5,
  custName: '테스트고객',
  custNameTxt: '',
  workOrder: '',
  remark: '',
  workFrDate: '',
  workToDate: '',
  costType: 0,
  costTypeName: '',
  cCtrSeq: 0,
  cCtrName: '',
  confirm: '1',
  workProgress: '',
  workResult: '',
  workDueDate: '',
  partAmt: 0,
  ...over,
});

const repoWith = (rows: RepairResultInquiryRow[]) =>
  ({ query: jest.fn().mockResolvedValue(rows) }) as unknown as SvcRepairResultInquiryRepository;

describe('SvcRepairResultInquiryService', () => {
  it('repo.query 결과를 그대로 { total, rows }로 감싼다 (필터 있음 → params 그대로 전달)', async () => {
    const rows = [row({ workProgressSeq: 1 }), row({ workProgressSeq: 2 })];
    const repo = repoWith(rows);
    const svc = new SvcRepairResultInquiryService(repo);

    const result = await svc.list({ custSeq: 5 });

    expect(repo.query).toHaveBeenCalledWith({ custSeq: 5 });
    expect(result.total).toBe(2);
    expect(result.rows).toEqual(rows);
  });

  it('빈 결과는 total 0', async () => {
    const svc = new SvcRepairResultInquiryService(repoWith([]));
    const result = await svc.list({ custSeq: 5, recvNo: 'AS2013' });
    expect(result).toEqual({ total: 0, rows: [] });
  });

  it('무필터 가드: 검색조건이 전혀 없으면 finishDateFrom/To를 최근 90일로 강제', async () => {
    const repo = repoWith([]);
    const svc = new SvcRepairResultInquiryService(repo);

    await svc.list({});

    const call = (repo.query as jest.Mock).mock.calls[0][0] as {
      finishDateFrom?: string;
      finishDateTo?: string;
    };
    expect(call.finishDateFrom).toMatch(/^\d{8}$/);
    expect(call.finishDateTo).toMatch(/^\d{8}$/);
  });

  it('무필터 가드: recvNo 등 검색조건이 있으면 finishDateFrom/To를 임의로 채우지 않음', async () => {
    const repo = repoWith([]);
    const svc = new SvcRepairResultInquiryService(repo);

    await svc.list({ recvNo: 'AS2026' });

    const call = (repo.query as jest.Mock).mock.calls[0][0] as {
      finishDateFrom?: string;
      finishDateTo?: string;
    };
    expect(call.finishDateFrom).toBeUndefined();
    expect(call.finishDateTo).toBeUndefined();
  });
});
