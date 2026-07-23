import { SvcProcessInquiryService } from './process-inquiry.service';
import { ProcessInquiryRow, SvcProcessInquiryRepository } from './process-inquiry.repository';

const row = (over: Partial<ProcessInquiryRow>): ProcessInquiryRow =>
  ({
    procSeq: 1,
    procNo: 'PR001',
    custSeq: 10,
    custName: '테스트고객',
    recvSeq: 5,
    recvNo: 'RV001',
    recvName: '접수자',
    procState: 0,
    procStateName: null,
    procDate: '20260701',
    procDeptSeq: null,
    procDeptName: null,
    procEmpSeq: null,
    procEmpName: null,
    pjtSeq: null,
    pjtName: null,
    itemSeq: null,
    itemName: null,
    itemNo: null,
    spec: null,
    serialNo: null,
    lotNo: null,
    asHClass: null,
    asHClassName: null,
    asMClass: null,
    asMClassName: null,
    asLClass: null,
    asLClassName: null,
    errHClass: null,
    errHClassName: null,
    errMClass: null,
    errMClassName: null,
    errLClass: null,
    errLClassName: null,
    remark: null,
    asState: null,
    asCause: null,
    asMeasure: null,
    asWorkList: null,
    recvDate: null,
    recvTime: null,
    reqDate: null,
    reqTime: null,
    reqName: null,
    reqCall: null,
    recvDeptName: null,
    recvEmpName: null,
    bizUnit: null,
    bizUnitName: null,
    procPhoto: null,
    fileSeq: null,
    repairTime: null,
    toolSeq: null,
    toolNo: null,
    toolName: null,
    umGuarantTypeName: null,
    smExpKindName: null,
    umCostType: null,
    umCostTypeName: null,
    asProcCd: null,
    asProcName: null,
    ...over,
  }) as ProcessInquiryRow;

const repoWith = (rows: ProcessInquiryRow[]) =>
  ({
    query: jest.fn().mockResolvedValue(rows),
  }) as unknown as SvcProcessInquiryRepository;

describe('SvcProcessInquiryService', () => {
  it('list: repo 결과를 {total, rows}로 래핑', async () => {
    const repo = repoWith([row({ procSeq: 1 }), row({ procSeq: 2 })]);
    const svc = new SvcProcessInquiryService(repo);
    const result = await svc.list({ recvNo: 'RV001' });
    expect(result.total).toBe(2);
    expect(result.rows).toHaveLength(2);
    expect(repo.query).toHaveBeenCalledWith(expect.objectContaining({ recvNo: 'RV001' }));
  });

  it('list: 검색조건이 전혀 없으면 최근 90일로 procDateFrom/To를 강제 채움', async () => {
    const repo = repoWith([]);
    const svc = new SvcProcessInquiryService(repo);
    await svc.list({});
    const calledWith = (repo.query as jest.Mock).mock.calls[0][0];
    expect(calledWith.procDateFrom).toMatch(/^\d{8}$/);
    expect(calledWith.procDateTo).toMatch(/^\d{8}$/);
  });

  it('list: recvNo 등 검색조건이 있으면 procDateFrom을 임의로 채우지 않음', async () => {
    const repo = repoWith([]);
    const svc = new SvcProcessInquiryService(repo);
    await svc.list({ recvNo: 'RV001' });
    const calledWith = (repo.query as jest.Mock).mock.calls[0][0];
    expect(calledWith.procDateFrom).toBeUndefined();
  });
});
