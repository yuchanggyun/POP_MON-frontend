// mrpCodes 순수함수·정의 단위 테스트 (node:test)
// 실행: cd frontend && node --test lib/mrpCodes.test.mjs
import { test } from 'node:test';
import assert from 'node:assert';
import {
  SS1_COLS, SS3_COLS, SS4_COLS, SS5_COLS, SS3_OUT_ORDINALS,
  SERCH_FLAGS, DEFAULTS, trimFlag, toNum, fmtQty, ymdDash,
} from './mrpCodes.mjs';

test('SERCH_FLAGS — 확정 콤보 3종 (agent5 §4 실측)', () => {
  assert.deepEqual(SERCH_FLAGS.map((s) => s.value), [2000295001, 2000295002, 2000295003]);
  assert.equal(SERCH_FLAGS[0].label, '전체');
});

test('DEFAULTS — 화면 기본값 (agent5 §6 실측: CPT=1, BOOM PUMP=2002055)', () => {
  assert.equal(DEFAULTS.bizUnit, 1);
  assert.equal(DEFAULTS.specSeq, 2002055);
  assert.equal(DEFAULTS.serchFlag, 2000295001);
});

test('SS3_OUT_ORDINALS — ItemQuery 33컬럼 서수 (agent1 §2 실측, PoQty 중복 분리)', () => {
  assert.equal(SS3_OUT_ORDINALS.length, 33);
  assert.equal(SS3_OUT_ORDINALS[15], 'PoQty');      // 16번째 = 테이블 원본
  assert.equal(SS3_OUT_ORDINALS[16], 'PoQtyCalc');  // 17번째 = OrderQty−StkQty 계산값
  assert.equal(SS3_OUT_ORDINALS[0], 'OrderSeq');
  assert.equal(SS3_OUT_ORDINALS[32], 'IsCfmUserName');
});

test('그리드 컬럼 수 — SS1 12 / SS3 33 / SS4 7 / SS5 15', () => {
  assert.equal(SS1_COLS.length, 12);
  assert.equal(SS3_COLS.length, 33);
  assert.equal(SS4_COLS.length, 7);
  assert.equal(SS5_COLS.length, 15);
});

test('trimFlag — nchar 트레일링 스페이스 (agent1 §1 IsCon "1 " 실측)', () => {
  assert.equal(trimFlag('1 '), '1');
  assert.equal(trimFlag(null), '0');
  assert.equal(trimFlag('0'), '0');
});

test('toNum — decimal 문자열/숫자/NULL', () => {
  assert.equal(toNum('2.00000'), 2);
  assert.equal(toNum(3), 3);
  assert.equal(toNum(null), null);
  assert.equal(toNum(''), null);
});

test('fmtQty — 천단위 콤마 + 불필요 소수 제거', () => {
  assert.equal(fmtQty('1234.50000'), '1,234.5');
  assert.equal(fmtQty(null), '');
});

test('ymdDash — YYYYMMDD → YYYY-MM-DD (미형식은 원문 유지)', () => {
  assert.equal(ymdDash('20250401'), '2025-04-01');
  assert.equal(ymdDash(''), '');
  assert.equal(ymdDash('2025-04-01 14:10:58'), '2025-04-01 14:10:58');
});
