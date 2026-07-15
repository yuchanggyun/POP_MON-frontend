// specPrepCodes 순수함수 단위 테스트 (node:test)
// 실행: cd frontend && node --test lib/specPrepCodes.test.mjs
import { test } from 'node:test';
import assert from 'node:assert';
import {
  PREP_STATE, trimFlag, hasItemNo, classifyPrepState, buildManageGroupName,
} from './specPrepCodes.mjs';

test('trimFlag — nchar 패딩 제거', () => {
  assert.equal(trimFlag('1 '), '1');
  assert.equal(trimFlag('1'), '1');
  assert.equal(trimFlag('  '), '');
  assert.equal(trimFlag(null), '');
  assert.equal(trimFlag(undefined), '');
});

test('hasItemNo — 사양품번 채움 판정 (공백만 있으면 미채움)', () => {
  assert.equal(hasItemNo({ ItemNo: 'FA310-0413A' }), true);
  assert.equal(hasItemNo({ ItemNo: '  ' }), false);
  assert.equal(hasItemNo({ ItemNo: '' }), false);
  assert.equal(hasItemNo({ ItemNo: null }), false);
  assert.equal(hasItemNo({}), false);
});

test('classifyPrepState — PuCheck=1 ⟹ ItemNo 있음 불변식(실측 예외 0건) 기준', () => {
  // 사양품번 없음 → 개발 단계
  assert.equal(classifyPrepState({ ItemNo: null, PuCheck: null }), PREP_STATE.NO_ITEM);
  // 사양품번 있고 구매 체크 안 됨 → 구매 미조치 (실측 38,954행)
  assert.equal(classifyPrepState({ ItemNo: 'A-1', PuCheck: null }), PREP_STATE.PU_PENDING);
  assert.equal(classifyPrepState({ ItemNo: 'A-1', PuCheck: '0 ' }), PREP_STATE.PU_PENDING);
  // 사양품번 있고 구매 체크됨 → 완료 (실측 45,924행)
  assert.equal(classifyPrepState({ ItemNo: 'A-1', PuCheck: '1' }), PREP_STATE.DONE);
  assert.equal(classifyPrepState({ ItemNo: 'A-1', PuCheck: '1 ' }), PREP_STATE.DONE);
});

test('buildManageGroupName — 회의록 표기 "0201_제조" 재현', () => {
  assert.equal(buildManageGroupName('0201', '제조'), '0201_제조');
  assert.equal(buildManageGroupName('0413 ', '제조'), '0413_제조');
  assert.equal(buildManageGroupName('0201', null), '0201');
  assert.equal(buildManageGroupName(null, '제조'), '제조');
  assert.equal(buildManageGroupName(null, null), '');
});
