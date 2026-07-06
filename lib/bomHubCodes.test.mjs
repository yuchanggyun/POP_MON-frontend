// bomHubCodes 순수함수 단위 테스트 (node:test)
// 실행: cd frontend && node --test lib/bomHubCodes.test.mjs
import { test } from 'node:test';
import assert from 'node:assert';
import { PO_STATUS, normalizeFlag, normalizeYmd, pickPbomColumns } from './bomHubCodes.mjs';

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
