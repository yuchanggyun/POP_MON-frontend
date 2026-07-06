// bomHubCodes 순수함수 단위 테스트 (node:test)
// 실행: cd frontend && node --test lib/bomHubCodes.test.mjs
import { test } from 'node:test';
import assert from 'node:assert';
import {
  PO_STATUS, PBOM_GRID_COLS, DEFAULT_GRID_KEYS, normalizeFlag, normalizeYmd, normalizeIsoDate,
  pickPbomColumns, pbomRowColor,
} from './bomHubCodes.mjs';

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

test('normalizeIsoDate — IOChkDate 실측(datetime) → yyyy-mm-dd (Date 객체 및 ISO 문자열 모두 처리)', () => {
  // 2026-07-06 EAP36/2026_002·OrderInfoSeq=457(ERL33CW/2025_001) 실DB 검증: IOChkDate는 datetime 컬럼,
  // mssql 드라이버가 Date 인스턴스 반환 → API JSON 응답 시 ISO 문자열로 직렬화됨
  assert.equal(normalizeIsoDate(new Date('2025-10-16T12:20:11.373Z')), '2025-10-16');
  assert.equal(normalizeIsoDate('2025-10-16T12:20:11.373Z'), '2025-10-16');
  assert.equal(normalizeIsoDate(null), null);
  assert.equal(normalizeIsoDate(''), null);
  assert.equal(normalizeIsoDate(undefined), null);
});

test('PBOM_GRID_COLS — 원본 ssnew2_sheets.json(117컬럼) 제외규칙 적용 후 97개 (Task 8 §B)', () => {
  assert.equal(PBOM_GRID_COLS.length, 97);
  const keys = PBOM_GRID_COLS.map((c) => c.key);
  assert.equal(new Set(keys).size, keys.length, '중복 key 없어야 함');
});

test('PBOM_GRID_COLS — 제외 규칙 1(SP 미반환) + 2(내부코드) 필드 미포함', () => {
  const keys = new Set(PBOM_GRID_COLS.map((c) => c.key));
  const excluded = [
    // 규칙1: SP 미반환 (편집용/타조회용)
    'Sel', 'Select', 'EBOMCheck', 'Price', 'Amt', 'ChildRev', 'ParentRev',
    // 규칙2: 내부코드류
    'AttrMfgSeq', 'IOChkUserSeq', 'ParentProcSeq', 'AssetSeq', 'UnitSeq', 'ItemSeq',
    'OrderInfoSeq', 'BizUnit', 'SpecSeq', 'SpecSerl', 'BomOrderSeq', 'BomOrderSerl', 'ProcSeq',
  ];
  for (const k of excluded) assert.ok(!keys.has(k), `${k}는 제외되어야 함`);
});

test('PBOM_GRID_COLS — 매핑 정정 반영 (Task 8 §A 실측 정정)', () => {
  const byLabel = Object.fromEntries(PBOM_GRID_COLS.map((c) => [c.label, c]));
  assert.equal(byLabel['항번']?.key, 'Chknum', '항번=Chknum (기존 BomOrderSerl 오류 정정)');
  assert.equal(byLabel['유상사급']?.key, 'PDYn', '유상사급=PDYn (기존 ConsignedMatYN 오류 정정)');
  assert.equal(byLabel['무상사급']?.key, 'ConsignedMatYN', '무상사급=ConsignedMatYN (별도 컬럼)');
  assert.equal(byLabel['생산BOM']?.key, 'PlmYN', '생산BOM=PlmYN (기존 PDYn 오류 정정)');
  assert.equal(byLabel['불출']?.key, 'InOutCheckYN', '불출=InOutCheckYN (기존 MatYn 오류 정정)');
  assert.equal(byLabel['원소재사용여부']?.key, 'MatYn', '원소재사용여부=MatYn (별도 컬럼)');
  assert.equal(byLabel['자재명']?.key, 'ItemName', '캡션 정정: 품명→자재명');
});

test('PBOM_GRID_COLS — 케이싱 정정 (시트 MrpYN → SP 실반환 MRPYN)', () => {
  const mrp = PBOM_GRID_COLS.find((c) => c.label === 'MRP진행여부');
  assert.ok(mrp, 'MRP진행여부 컬럼 존재');
  assert.equal(mrp.key, 'MRPYN');
  assert.equal(mrp.kind, 'flag');
});

test('DEFAULT_GRID_KEYS — 기본 표시 컬럼 10개, 순서 일치, 전부 PBOM_GRID_COLS key에 존재 (Task 10 §A)', () => {
  assert.deepEqual(DEFAULT_GRID_KEYS, [
    'SortKey', 'SpecDetailName', 'SpecDetailNameK', 'PQty', 'BOMLevel',
    'Chknum', 'ParentPartNo', 'ItemNo', 'Qty', 'POYn',
  ]);
  assert.equal(DEFAULT_GRID_KEYS.length, 10);
  const validKeys = new Set(PBOM_GRID_COLS.map((c) => c.key));
  for (const k of DEFAULT_GRID_KEYS) assert.ok(validKeys.has(k), `${k}는 PBOM_GRID_COLS에 존재해야 함`);
});

test('PBOM_GRID_COLS — CellType→kind 렌더 매핑 스팟체크', () => {
  const byKey = Object.fromEntries(PBOM_GRID_COLS.map((c) => [c.key, c]));
  assert.equal(byKey.SortKey.kind, 'num'); // CellType 1
  assert.equal(byKey.ItemNo.kind, 'text'); // CellType 0
  assert.equal(byKey.ProcName.kind, 'text'); // CellType 2 (콤보)
  assert.equal(byKey.POYn.kind, 'flag'); // CellType 4
  assert.equal(byKey.RequestDate.kind, 'ymd'); // CellType 6 (일반 날짜)
  assert.equal(byKey.IOChkDate.kind, 'iochkdate'); // CellType 6, 실측 후 별도 처리
});

test('PBOM_GRID_COLS — 초기 폭 = round(ColWIdth*1.6), 최소 40px', () => {
  const byKey = Object.fromEntries(PBOM_GRID_COLS.map((c) => [c.key, c]));
  assert.equal(byKey.SortKey.width, 48); // 30*1.6=48
  assert.equal(byKey.ItemNo.width, 128); // 80*1.6=128
  assert.ok(PBOM_GRID_COLS.every((c) => c.width >= 40));
});

test('pickPbomColumns — GRID_COLS 필드 전부 선별 + 플래그/날짜 정규화', () => {
  const raw = {
    SortKey: 3, SpecDetailName: '0201_구매사양서', SpecDetailNameK: '샤시구매사양서',
    PQty: '1.00', BOMLevel: '01', Chknum: '01', ParentPartNo: 'FA110-0098', ItemNo: 'FA110-0098',
    Qty: '1.00', POYn: '1 ', PDYn: '0 ', NeedQty1: '1.00', MatYn: '0 ', IsStop: '1 ',
    PlmYN: '1 ', InOutCheckYN: '0 ', ItemName: 'CHASSIS', SupplyInfo: '', ConsignedMatYN: '0 ',
    Spec: 'FE 6x4', UnitName: 'EA', RequestDate: '20260521', RequestYN: '0 ', OrderQty: '1.00',
    ApproReqQty: '1.00', DelvInQty: '1.00', MRPYN: '0', IOChkDate: null,
    // 제외 대상(편집용/내부코드) — 결과에 없어야 함
    Sel: 'IGNORED', Select: 'IGNORED', Price: 999, Amt: 999, ChildRev: 'x', ParentRev: 'x',
    AttrMfgSeq: 1, IOChkUserSeq: 1, BomOrderSeq: 9, BomOrderSerl: 1, ItemSeq: 745888,
  };
  const out = pickPbomColumns(raw);
  // 매핑 정정된 필드 값 확인
  assert.equal(out.Chknum, '01');
  assert.equal(out.PDYn, false);
  assert.equal(out.PlmYN, true);
  assert.equal(out.InOutCheckYN, false);
  assert.equal(out.MatYn, false);
  assert.equal(out.ConsignedMatYN, false);
  assert.equal(out.RequestDate, '2026-05-21');
  assert.equal(out.IOChkDate, null);
  assert.equal(out.ItemNo, 'FA110-0098');
  // GRID_COLS 모든 key가 출력에 존재
  for (const c of PBOM_GRID_COLS) assert.ok(c.key in out, `${c.key}가 pickPbomColumns 출력에 있어야 함`);
  // 제외 필드는 출력에 없어야 함
  for (const k of ['Sel', 'Select', 'Price', 'Amt', 'ChildRev', 'ParentRev', 'AttrMfgSeq', 'IOChkUserSeq', 'BomOrderSeq', 'BomOrderSerl', 'ItemSeq']) {
    assert.ok(!(k in out), `${k}는 출력에 없어야 함`);
  }
});

test('pickPbomColumns — SupplyInfo 중복컬럼 배열 반환 방어 (2026-07-06 EAP36 실DB 관측)', () => {
  // evdm_SPDPBOMALLQuery 실측: SupplyInfo가 SP 내부 중복 SELECT로 mssql 드라이버에서 배열로 반환됨
  const out = pickPbomColumns({ SupplyInfo: ['', '수급코드A'] });
  assert.equal(out.SupplyInfo, '수급코드A');
  const out2 = pickPbomColumns({ SupplyInfo: ['', ''] });
  assert.equal(out2.SupplyInfo, null);
});

test('pickPbomColumns — 배열 방어 대칭화: flag 계열도 normalizeCell 선통과 (첫 비어있지 않은 요소 채택)', () => {
  const out = pickPbomColumns({ POYn: ['1 ', '0 '] });
  assert.equal(out.POYn, true);
});

test('pbomRowColor — 원본 Lua 규칙 순서 재현 (2026-07-06 실측)', () => {
  const base = { POYn: false, IsStop: false, InOutCheckYN: false, RequestYN: false, OrderQty: '1', ApproReqQty: '0', DelvInQty: '0' };
  assert.equal(pbomRowColor({ ...base }), '#FDE9D9');                                    // 비구매
  assert.equal(pbomRowColor({ ...base, POYn: true }), '#FFFF99');                        // 구매+품의잔량>0
  assert.equal(pbomRowColor({ ...base, POYn: true, ApproReqQty: '1' }), '#66FF99');      // 품의완료+입고미완
  assert.equal(pbomRowColor({ ...base, POYn: true, ApproReqQty: '1', DelvInQty: '1' }), '#FFFFFF'); // 입고완료
  assert.equal(pbomRowColor({ ...base, POYn: true, DelvInQty: '2' }), '#FFFFFF');        // Fqty>0이어도 InQty<=0이 나중 if — 흰색
  assert.equal(pbomRowColor({ ...base, IsStop: true }), '#FFFFFF');                      // 구매중단 (POYn=0 살구를 덮음)
  assert.equal(pbomRowColor({ ...base, InOutCheckYN: true }), '#F5F5F5');                // 불출 (최종 덮어씀)
  assert.equal(pbomRowColor({ ...base, RequestYN: true }), '#F61D52');                   // 계획일자 요청 (최우선)
  assert.equal(pbomRowColor({ ...base, InOutCheckYN: true, RequestYN: true }), '#F61D52'); // exec9 내 순서: RequestYN이 마지막
});

test('pickPbomColumns — InOutCheckYN/RequestYN 플래그 선별 확인', () => {
  const out = pickPbomColumns({ InOutCheckYN: '1 ', RequestYN: '0 ' });
  assert.equal(out.InOutCheckYN, true);
  assert.equal(out.RequestYN, false);
});
