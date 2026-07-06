// bomHubCodes 순수함수 단위 테스트 (node:test)
// 실행: cd frontend && node --test lib/bomHubCodes.test.mjs
import { test } from 'node:test';
import assert from 'node:assert';
import { PO_STATUS, normalizeFlag, normalizeYmd, pickPbomColumns, pbomRowColor } from './bomHubCodes.mjs';

test('PO_STATUS — 라디오 6종 코드값 (2026-07-06 SP 소스 실측)', () => {
  assert.deepEqual(PO_STATUS.map((s) => s.value), [
    2000279001, 2000279002, 2000279003, 2000279004, 2000279005, 2000279006,
  ]);
  assert.equal(PO_STATUS[0].label, '선택안함');
  assert.equal(PO_STATUS[5].label, '구매입고 미진행');
});

test('normalizeFlag — nchar 패딩("1 ") 처리', () => {
  assert.equal(normalizeFlag('1 '), true);
  assert.equal(normalizeFlag('1'), true);
  assert.equal(normalizeFlag('0 '), false);
  assert.equal(normalizeFlag(null), false);
  assert.equal(normalizeFlag(''), false);
});

test('normalizeYmd — yyyymmdd → yyyy-mm-dd', () => {
  assert.equal(normalizeYmd('20260521'), '2026-05-21');
  assert.equal(normalizeYmd(''), null);
  assert.equal(normalizeYmd(null), null);
  assert.equal(normalizeYmd('abc'), null);
});

test('pickPbomColumns — 선별 + 플래그/날짜 정규화', () => {
  const raw = {
    SortKey: 3, SpecDetailName: '0201_구매사양서', SpecDetailNameK: '샤시구매사양서',
    PQty: '1.00', BOMLevel: '01', BomOrderSerl: 1,
    PItemNo: 'FA110-0098', ParentPartNo: 'FA110-0098', ItemNo: 'FA110-0098',
    ItemName: 'CHASSIS', Spec: 'FE 6x4', UnitName: 'EA',
    Qty: '1.00', NeedQty1: '1.00', OrderQty: '1.00',
    POYn: '1 ', PDYn: '0 ', MatYn: '0 ', ConsignedMatYN: '0 ', IsStop: '1 ',
    SupplyInfo: '', RequestDate: '20260521', StkQty: '0', RevQty: '0', WHName: null,
    POReqQty: null, ApproReqQty: null, POQty: null, DelvQty: null, DelvInQty: null,
    IOChkUserName: null, IOChkDate: null, ProcName: null, ControlNo: '샤시장치',
    OrderInfoSeq: 1101, BomOrderSeq: 9, ItemSeq: 745888,
    Chknum: 'IGNORED', PurPrice: 'IGNORED', // 선별 제외 대상
  };
  const out = pickPbomColumns(raw);
  assert.equal(out.POYn, true);
  assert.equal(out.IsStop, true);
  assert.equal(out.PDYn, false);
  assert.equal(out.RequestDate, '2026-05-21');
  assert.equal(out.ItemNo, 'FA110-0098');
  assert.ok(!('Chknum' in out));
  assert.ok(!('PurPrice' in out));
});

test('pbomRowColor — 원본 Lua 규칙 순서 재현 (2026-07-06 실측)', () => {
  const base = { POYn: false, IsStop: false, InOutCheckYN: false, RequestYN: false, OrderQty: '1', ApproReqQty: '0', DelvInQty: '0' };
  assert.equal(pbomRowColor({ ...base }), '#FDE9D9');                                    // 비구매
  assert.equal(pbomRowColor({ ...base, POYn: true }), '#FFFF99');                        // 구매+품의잔량>0
  assert.equal(pbomRowColor({ ...base, POYn: true, ApproReqQty: '1' }), '#66FF99');      // 품의완료+입고미완
  assert.equal(pbomRowColor({ ...base, POYn: true, ApproReqQty: '1', DelvInQty: '1' }), '#FFFFFF'); // 입고완료
  assert.equal(pbomRowColor({ ...base, POYn: true, DelvInQty: '2' }), '#FFFFFF');        // Fqty>0이어도 InQty<=0이 나중 if — 흰색
  assert.equal(pbomRowColor({ ...base, IsStop: true }), '#FFFFFF');                      // 구매중단 (POYn=0 살구를 덮음)
  assert.equal(pbomRowColor({ ...base, InOutCheckYN: true }), '#F5F5F5');                // 출하완료분 (최종 덮어씀)
  assert.equal(pbomRowColor({ ...base, RequestYN: true }), '#F61D52');                   // 계획일자 요청 (최우선)
  assert.equal(pbomRowColor({ ...base, InOutCheckYN: true, RequestYN: true }), '#F61D52'); // exec9 내 순서: RequestYN이 마지막
});

test('pickPbomColumns — InOutCheckYN/RequestYN 플래그 선별 추가', () => {
  const out = pickPbomColumns({ InOutCheckYN: '1 ', RequestYN: '0 ' });
  assert.equal(out.InOutCheckYN, true);
  assert.equal(out.RequestYN, false);
});
