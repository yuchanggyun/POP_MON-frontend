// frontend/lib/bomHubMgmt.test.mjs — 실행: cd frontend && node --test lib/bomHubMgmt.test.mjs
// BOMHub 관리(2003430) 조회 도메인 순수함수 단위테스트. DB 미접속.
//
// ⚠ 브리프(bhm-task-3-brief.md Step1) 원안 대비 편차 1건 — 명시적으로 알고 반영한 것이다:
//   브리프의 buildOrderInfoFields 예시는 3필드({BizUnit,SpecSeq,DVStatus})였으나,
//   T1 manifest(docs/bomhub-mgmt-web/probes/query-contract.md #2)가 EVDM_SPDSpecOrderInfoQuery_WEB의
//   OPENXML WITH 절을 직접 실측한 결과는 4필드(BizUnit,SpecSeq,InOutCheckYN,DVStatus)다.
//   브리프가 참조한 write-audit §3은 InOutCheckYN을 누락한 오류였고, manifest가 이를 정정했다.
//   manifest 헤더 자체가 "T2·T3은 이 manifest가 정본"이라 명시한다. InOutCheckYN을 비워 보내면
//   SP WHERE 절이 `@X='0' OR (@X='1' AND ...)` 형태라 양쪽 다 거짓이 되어 조용히 0행이 되는 함정이
//   이 코드베이스에서 반복 실증돼 있다(bomHubPbomCost.mjs 등 다수). 그래서 테스트를 4필드 기준으로 쓴다.
import test from 'node:test';
import assert from 'node:assert';
import {
  buildSpecFields, buildOrderInfoFields, buildStructureFields, buildItemFields, buildEbomFields,
  mergeLock, mergeCommentLock,
} from './bomHubMgmt.mjs';

test('buildSpecFields — BizUnit만 받고 SpecSeq=0 고정(마스터 전체 조회 관행)', () => {
  assert.deepStrictEqual(buildSpecFields({ bizUnit: 2 }), { BizUnit: 2, SpecSeq: 0 });
});

test('buildOrderInfoFields — manifest 4필드(InOutCheckYN 포함), 값 통과 + 기본값 0(전체)', () => {
  const f = buildOrderInfoFields({ bizUnit: 3, specSeq: 12, dvStatus: '' });
  assert.deepStrictEqual(f, { BizUnit: 3, SpecSeq: 12, InOutCheckYN: '0', DVStatus: '' });
});

test('buildOrderInfoFields — inOutCheckYN override 값이 그대로 통과한다', () => {
  const f = buildOrderInfoFields({ bizUnit: 3, specSeq: 12, dvStatus: '', inOutCheckYN: '1' });
  assert.strictEqual(f.InOutCheckYN, '1');
});

test('buildStructureFields — BizUnit/SpecSeq 통과', () => {
  assert.deepStrictEqual(buildStructureFields({ bizUnit: 2, specSeq: 2002042 }), { BizUnit: 2, SpecSeq: 2002042 });
});

test('buildItemFields — manifest 7필드(EVDM_SPDSpecOrderInfoItemQuery_WEB DataBlock4), 기본값', () => {
  const f = buildItemFields({ bizUnit: 2, specSeq: 2002042, orderInfoSeq: 1101 });
  assert.deepStrictEqual(f, {
    BizUnit: 2, SpecSeq: 2002042, ModelSeq: 0, SerialNo: '', OrderInfoSeq: 1101, ProdPlanSeq: 0, ProdPlanNo: '',
  });
});

test('buildEbomFields — manifest 12필드, BizUnit은 문자열로 강제(NVARCHAR(50) 계약)', () => {
  const f = buildEbomFields({ itemNo: 'FA510-0014E', bizUnit: 2 });
  assert.strictEqual(f.BizUnit, '2');
  assert.strictEqual(typeof f.BizUnit, 'string');
  assert.deepStrictEqual(Object.keys(f).sort(), [
    'AssetSeq', 'BizUnit', 'IsGroupItem', 'ItemBomRev', 'ItemNo', 'ItemSeq',
    'ModelSeq', 'OrderInfoSeq', 'Qty', 'SerialNo', 'SpecSeq', 'SpecSerl',
  ]);
});

test('buildEbomFields — BizUnit 빈값은 거부(빈 BizUnit이면 Spread CASE가 ELSE로 빠져 결과 왜곡)', () => {
  assert.throws(() => buildEbomFields({ bizUnit: '' }), /bizUnit/);
  assert.throws(() => buildEbomFields({}), /bizUnit/);
});

test('mergeLock lastdt — 키 매칭 행에 _lock 부착, 미매칭은 null', () => {
  const rows = [{ OrderInfoSeq: 1 }, { OrderInfoSeq: 2 }];
  const locks = [{ OrderInfoSeq: 1, LastDateTime: new Date('2026-01-01T00:00:00Z') }];
  const out = mergeLock(rows, locks, ['OrderInfoSeq'], 'lastdt');
  assert.strictEqual(out[0]._lock.LastDateTime, '2026-01-01T00:00:00.000Z');
  assert.strictEqual(out[1]._lock.LastDateTime, null);
  assert.notStrictEqual(out, rows); // 불변 — 새 배열
});

// 리뷰 Critical 픽스(2026-08-03) — Evdm_TPDSpecD 실컬럼(.206 실측)에는 SpecGroupName이 없다.
// _lock 스냅샷은 실컬럼 4종(SpecGroupSerl,ControlNo,ManageCode,SpecDetailName)만 쓴다 —
// T4가 TRAN 내 이 테이블을 실컬럼으로 재조회해 대조하므로 파생값(SpecGroupName)을 넣으면 대조 불능.
test('mergeLock fields — 지정 필드 스냅샷(structures 실컬럼 4종)', () => {
  const out = mergeLock(
    [{ SpecSerl: 5 }],
    [{ SpecSerl: 5, ControlNo: 'C1', ManageCode: 'M', SpecGroupSerl: 1, SpecDetailName: 'D1' }],
    ['SpecSerl'], 'fields', ['SpecGroupSerl', 'ControlNo', 'ManageCode', 'SpecDetailName'],
  );
  assert.deepStrictEqual(out[0]._lock, { SpecGroupSerl: 1, ControlNo: 'C1', ManageCode: 'M', SpecDetailName: 'D1' });
});

test('mergeLock — 복합키(OrderInfoSeq+SpecSerl) 매칭', () => {
  const rows = [{ OrderInfoSeq: 1, SpecSerl: 5 }, { OrderInfoSeq: 1, SpecSerl: 6 }];
  const locks = [{ OrderInfoSeq: 1, SpecSerl: 5, LastDateTime: null }];
  const out = mergeLock(rows, locks, ['OrderInfoSeq', 'SpecSerl'], 'lastdt');
  assert.strictEqual(out[0]._lock.LastDateTime, null);
  assert.strictEqual(out[1]._lock.LastDateTime, null); // 미매칭도 null(구분 불가 — 존재 자체는 API 상위에서 판단)
});

// 리뷰 C1 픽스(컨트롤러 확정 ⓐ, 2026-08-03) — queryItems가 comment 저장(T6, EVDM_TPDBomPartInfo
// 키 BizUnit+ItemNo)용 낙관적 락을 SS2 자체 저장(_lock, OrderInfoSeq+SpecSerl)과 **별도 필드**로 부착.
// 통제 Critical 2 픽스(2026-08-23) — _commentLock에 DesignComment도 함께 부착됨(이전엔 LastDateTime만).
// 원본 SP(EVDM_SPDSpecOrderInfoItemCommentSave) 기존행 UPDATE가 LastDateTime을 갱신하지 않는 결함이라
// commentSave 체인이 값(DesignComment) 자체를 대조하도록 바뀌었기 때문(bomHubMgmtWrite.mjs 참조).
test('mergeCommentLock — ItemNo 매칭 행에 _commentLock(LastDateTime+DesignComment) 부착, 기존 _lock은 보존(별도 필드)', () => {
  const rows = [
    { OrderInfoSeq: 1, SpecSerl: 5, ItemNo: 'FA510-0014E', _lock: { LastDateTime: '2026-01-01T00:00:00.000Z' } },
    { OrderInfoSeq: 1, SpecSerl: 6, ItemNo: 'FA510-0015E', _lock: { LastDateTime: null } },
  ];
  const locks = [{ ItemNo: 'FA510-0014E', LastDateTime: new Date('2026-02-01T00:00:00Z'), DesignComment: '기존 코멘트' }];
  const out = mergeCommentLock(rows, locks);
  assert.strictEqual(out[0]._commentLock.LastDateTime, '2026-02-01T00:00:00.000Z');
  assert.strictEqual(out[0]._commentLock.DesignComment, '기존 코멘트');
  assert.strictEqual(out[0]._lock.LastDateTime, '2026-01-01T00:00:00.000Z', '_lock은 mergeCommentLock이 건드리면 안 됨');
  assert.strictEqual(out[1]._commentLock.LastDateTime, null); // 미매칭 → null
  assert.strictEqual(out[1]._commentLock.DesignComment, null); // 미매칭 → null
  assert.notStrictEqual(out, rows); // 불변 — 새 배열
});
// N1 정정 — mergeCommentLock 자체는 "충돌 판정"을 하지 않는다(순수 조회 결과 조립일 뿐). ItemNo가
// 빈값/결측이면 대조 불가라 {LastDateTime:null,DesignComment:null}을 채우지만, 그 값을 실제 쓰기 시점에
// 충돌로 막는 것은 bomHubMgmtWrite.mjs의 execMgmtChain — MISSING_KEY 가드(I6, ItemNo=''를 lock.keys
// 결측으로 판정)다.
test('mergeCommentLock — ItemNo 빈값/결측 행은 _commentLock:{LastDateTime:null,DesignComment:null}(대조 불가 표시 — 실제 쓰기 차단은 I6 MISSING_KEY 담당)', () => {
  const rows = [{ ItemNo: '' }, { ItemNo: null }, {}];
  const out = mergeCommentLock(rows, [{ ItemNo: 'X', LastDateTime: new Date(), DesignComment: 'x' }]);
  for (const r of out) assert.deepStrictEqual(r._commentLock, { LastDateTime: null, DesignComment: null });
});
