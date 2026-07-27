import { SvcRepairResultService } from './repair-result.service';
import { RepairResultRow } from './repair-result.repository';

function makeService(query = jest.fn(), write = jest.fn()) {
  const repo = { query };
  const writeRepo = { write };
  return new SvcRepairResultService(repo as never, writeRepo as never);
}

const sampleRow: RepairResultRow = {
  workProgressSeq: 1001,
  workOrderSeq: 55,
  recvSeq: 40860,
  recvNo: 'AS201301020004',
  workOrderDate: '20130102',
  empSeq: 3,
  empName: '홍길동',
  itemSeq: 10,
  itemNo: 'RHQ730',
  itemName: '실린더',
  laborCost: 50000,
  isFinish: '1',
  finishDate: '20130105',
  chargeType: 0,
  custSeq: 7,
  custName: '거래처A',
  custNameTxt: '',
  workOrder: 'W-1',
  remark: '',
  workFrDate: '20130102',
  workToDate: '20130105',
  costType: 0,
  costTypeName: '',
  cCtrSeq: 0,
  cCtrName: '',
  confirm: '1',
  workProgress: '',
  workResult: '완료',
  workDueDate: '',
  partAmt: 12000,
};

describe('SvcRepairResultService', () => {
  it('list: repository 결과를 {total, rows}로 매핑하고 recvSeq/userSeq를 그대로 전달', async () => {
    const query = jest.fn().mockResolvedValue([sampleRow]);
    const svc = makeService(query);

    const result = await svc.list({ recvSeq: 40860, userSeq: 603 });

    expect(query).toHaveBeenCalledWith({ recvSeq: 40860, userSeq: 603 });
    expect(result).toEqual({ total: 1, rows: [sampleRow] });
  });

  it('list: 결과 0건이면 total 0', async () => {
    const query = jest.fn().mockResolvedValue([]);
    const svc = makeService(query);

    const result = await svc.list({ recvSeq: 999999 });

    expect(result).toEqual({ total: 0, rows: [] });
  });

  it('save: writeRepo.write에 그대로 위임(Task D1)', async () => {
    const write = jest.fn().mockResolvedValue({ workProgressSeq: 15, items: [] });
    const svc = makeService(jest.fn(), write);
    const input = { header: { workingTag: 'A' as const, recvSeq: 1 } } as never;

    const result = await svc.save(input);

    expect(write).toHaveBeenCalledWith(input);
    expect(result).toEqual({ workProgressSeq: 15, items: [] });
  });
});
