// 점프 계약 유닛 — **클라이언트 안전 모듈**(서버 의존 없음)이라 페이지가 직접 import 한다.
import { test } from 'node:test';
import assert from 'node:assert';
import { LABEL_JUMP_KEY, buildLabelJumpPayload, parseLabelJumpPayload } from './labelJump.mjs';

test('LABEL_JUMP_KEY — 계약 문자열 고정(양쪽 페이지가 같은 키를 봐야 한다)', () => {
  assert.strictEqual(LABEL_JUMP_KEY, 'scm.dealStatements.jump.labelPrint');
});

// ─── 점프 계약 ───────────────────────────────────────────────────────────────
// ★키 함정: 거래명세서현황 SP 는 `Seq` 가 아니라 **`InvoiceSeq`** 로 내보낸다.
//   `row.Seq` 를 읽도록 잘못 고치면 전 행이 undefined → 버튼이 조용히 죽는다.
test('buildLabelJumpPayload — InvoiceSeq 를 seq 로 싣는다 (Seq 아님)', () => {
  const row = { InvoiceSeq: 914, DealNo: '201101060012   ', CustName: '한우기공', CustSeq: 23862 };
  const p = buildLabelJumpPayload(row, 1700000000000);
  assert.strictEqual(p.seq, 914);
  assert.strictEqual(p.dealNo, '201101060012');
  assert.strictEqual(p.custName, '한우기공');
});

test('buildLabelJumpPayload — 키가 없으면 null (버튼 비활성 신호)', () => {
  assert.strictEqual(buildLabelJumpPayload({ Seq: 914 }), null); // 잘못된 컬럼명
  assert.strictEqual(buildLabelJumpPayload({ InvoiceSeq: 0 }), null);
  assert.strictEqual(buildLabelJumpPayload(null), null);
});

// payload 는 클라이언트가 만든다 = 신뢰할 수 없다. 파손 입력에 예외를 던지지 않아야 한다.
test('parseLabelJumpPayload — 파손/형식위반은 예외 없이 null', () => {
  for (const bad of ['', 'not json', '{}', '{"seq":0}', '{"seq":"x"}', '{"seq":-1}', undefined, 123]) {
    assert.strictEqual(parseLabelJumpPayload(bad), null, `입력: ${String(bad)}`);
  }
});

test('parseLabelJumpPayload — 정상 payload 는 길이 상한을 적용해 복원', () => {
  const p = parseLabelJumpPayload(JSON.stringify({ seq: 914, dealNo: 'D'.repeat(100), custName: 'C'.repeat(200) }));
  assert.strictEqual(p.seq, 914);
  assert.strictEqual(p.dealNo.length, 40);
  assert.strictEqual(p.custName.length, 60);
});

// ★권한 판단에 payload 를 쓰지 않는다는 계약을 못 박는다 — payload 에 custSeq 가 아예 없다.
test('점프 payload 에는 권한 판단용 필드가 없다 (서버가 자기 힘으로 재검증)', () => {
  const p = buildLabelJumpPayload({ InvoiceSeq: 914, CustSeq: 23862 }, 0);
  assert.deepStrictEqual(Object.keys(p).sort(), ['custName', 'dealNo', 'savedAt', 'seq']);
  assert.strictEqual('custSeq' in p, false);
});
