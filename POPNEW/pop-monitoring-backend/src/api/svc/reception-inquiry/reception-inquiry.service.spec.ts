import { SvcReceptionInquiryService } from './reception-inquiry.service';
import { ReceptionInquiryFilter } from './reception-inquiry.repository';

function make(rows: Record<string, unknown>[]) {
  const repo = { query: jest.fn().mockResolvedValue(rows) };
  return { svc: new SvcReceptionInquiryService(repo as never), repo };
}

describe('SvcReceptionInquiryService', () => {
  it('빈 쿼리 → 기본값(CompanySeq=1, 날짜 SP 기본값 19990101~99991231, 나머지 0/빈문자열)으로 repo.query 호출', async () => {
    const { svc, repo } = make([]);
    const r = await svc.list({});
    expect(r).toEqual({ total: 0, rows: [] });
    const expected: ReceptionInquiryFilter = {
      companySeq: 1,
      custSeq: 0,
      recvDeptSeq: 0,
      recvEmpSeq: 0,
      deptSeq: 0,
      empSeq: 0,
      pjtSeq: 0,
      bizUnit: 0,
      itemSeq: 0,
      smExpKind: 0,
      asMClass: 0,
      asLClass: 0,
      asProcCd: 0,
      recvNo: '',
      reqName: '',
      lotNo: '',
      serialNo: '',
      itemNo: '',
      suffName: '',
      recvDateFr: '19990101',
      recvDateTo: '99991231',
      reqDateFr: '19990101',
      reqDateTo: '99991231',
    };
    expect(repo.query).toHaveBeenCalledWith(expected);
  });

  it('날짜 파라미터 YYYY-MM-DD → YYYYMMDD 정규화, 문자열/숫자 필터 트림·변환', async () => {
    const { svc, repo } = make([]);
    await svc.list({
      recvDateFr: '2026-07-01',
      recvDateTo: '2026-07-23',
      custSeq: '113730',
      recvNo: '  AS2026  ',
      itemSeq: 'not-a-number',
    });
    const call = repo.query.mock.calls[0][0] as ReceptionInquiryFilter;
    expect(call.recvDateFr).toBe('20260701');
    expect(call.recvDateTo).toBe('20260723');
    expect(call.custSeq).toBe(113730);
    expect(call.recvNo).toBe('AS2026');
    expect(call.itemSeq).toBe(0); // 숫자 변환 실패 시 0 (필터 없음)로 안전 폴백
  });

  it('repo 결과 행을 그대로 total/rows에 담아 반환', async () => {
    const raw = { recvSeq: 96869, recvNo: 'AS202707030001', custName: '테스트거래처' };
    const { svc } = make([raw]);
    const r = await svc.list({});
    expect(r.total).toBe(1);
    expect(r.rows[0]).toEqual(raw);
  });
});
