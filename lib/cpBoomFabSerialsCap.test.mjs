// frontend/lib/cpBoomFabSerialsCap.test.mjs — 실행: cd frontend && node --test lib/cpBoomFabSerialsCap.test.mjs
// NI-1(cpw3 Task2 재리뷰): 호기 생성 상한(1회 최대 8호기=64행)이 삭제 상한(64건)에서 정확히
// 역산되는지, 형식 오류·역전 범위(from>to)에서 오작동하지 않는지 검증한다. SerialsPanel.js 는
// React 컴포넌트라 하네스가 없어, 여기서 그 판정 로직(순수 함수로 분리)만 덮는다.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SERIALS_DELETE_MAX,
  ROWS_PER_UNIT,
  SERIALS_MAX_UNITS,
  serialsUnitCount,
  isOverSerialsCreateCap,
} from './cpBoomFabSerialsCap.mjs';

test('상수 — 삭제 상한(64)에서 역산한 생성 상한은 정확히 8호기다', () => {
  assert.equal(SERIALS_DELETE_MAX, 64);
  assert.equal(ROWS_PER_UNIT, 8, '기종 품번 1 + 공정품목 7 (SET_ORDER.length)');
  assert.equal(SERIALS_MAX_UNITS, 8, 'floor(64/8)');
  assert.ok(SERIALS_MAX_UNITS * ROWS_PER_UNIT <= SERIALS_DELETE_MAX, '상한 호기 수의 생성 행수는 삭제 상한(64) 이내');
  assert.ok((SERIALS_MAX_UNITS + 1) * ROWS_PER_UNIT > SERIALS_DELETE_MAX, '한 호기 더 만들면 삭제 상한 초과');
});

test('serialsUnitCount — 정상 범위는 (To - From + 1)', () => {
  assert.equal(serialsUnitCount('0001', '0001'), 1);
  assert.equal(serialsUnitCount('0001', '0008'), 8);
  assert.equal(serialsUnitCount('0010', '0017'), 8);
  assert.equal(serialsUnitCount('0001', '0009'), 9);
});

test('serialsUnitCount — 형식이 4자리 숫자가 아니면 0(호출자가 별도로 형식 오류 표시)', () => {
  assert.equal(serialsUnitCount('', ''), 0);
  assert.equal(serialsUnitCount('1', '0001'), 0);
  assert.equal(serialsUnitCount('0001', '10000'), 0);
  assert.equal(serialsUnitCount(undefined, undefined), 0);
});

test('serialsUnitCount — 역전 범위(From > To)는 0 이하를 반환한다(음수/이상값으로 상한 판정을 흔들지 않음)', () => {
  const n = serialsUnitCount('0005', '0003');
  assert.ok(n <= 0, `역전 범위는 0 이하여야 하는데 ${n}`);
});

test('isOverSerialsCreateCap — 정확히 8호기는 상한 초과가 아니다(경계값)', () => {
  assert.equal(isOverSerialsCreateCap('0001', '0007'), false);
  assert.equal(isOverSerialsCreateCap('0001', '0008'), false, '8호기 = 정확히 64행, 상한 이내');
});

test('isOverSerialsCreateCap — 9호기(72행)는 상한 초과다 — 9호기 이상에서 삭제 경로가 사라지는 시나리오(재리뷰 NI-1)', () => {
  assert.equal(isOverSerialsCreateCap('0001', '0009'), true);
});

test('isOverSerialsCreateCap — 역전 범위(From > To)는 상한 초과로 오판되지 않는다', () => {
  assert.equal(isOverSerialsCreateCap('0009', '0001'), false);
});

test('isOverSerialsCreateCap — 형식 오류 입력은 상한 초과로 오판되지 않는다(형식 오류는 별도 메시지가 담당)', () => {
  assert.equal(isOverSerialsCreateCap('', ''), false);
  assert.equal(isOverSerialsCreateCap('abcd', '0001'), false);
});
