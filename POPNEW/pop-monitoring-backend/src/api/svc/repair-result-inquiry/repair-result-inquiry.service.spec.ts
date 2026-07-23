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
  it('repo.query 결과를 그대로 { total, rows }로 감싼다', async () => {
    const rows = [row({ workProgressSeq: 1 }), row({ workProgressSeq: 2 })];
    const repo = repoWith(rows);
    const svc = new SvcRepairResultInquiryService(repo);

    const result = await svc.list({});

    expect(repo.query).toHaveBeenCalledWith({});
    expect(result.total).toBe(2);
    expect(result.rows).toEqual(rows);
  });

  it('빈 결과는 total 0', async () => {
    const svc = new SvcRepairResultInquiryService(repoWith([]));
    const result = await svc.list({ custSeq: 5, recvNo: 'AS2013' });
    expect(result).toEqual({ total: 0, rows: [] });
  });
});
