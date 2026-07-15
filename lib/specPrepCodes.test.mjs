// specPrepCodes 순수함수 단위 테스트 (node:test)
// 실행: cd frontend && node --test lib/specPrepCodes.test.mjs
import { test } from 'node:test';
import assert from 'node:assert';
import {
  PREP_STATE, trimFlag, classifyPrepState, pendingReasonFromItemNo, buildManageGroupName,
} from './specPrepCodes.mjs';

test('trimFlag — nchar 패딩 제거', () => {
  assert.equal(trimFlag('1 '), '1');
  assert.equal(trimFlag('1'), '1');
  assert.equal(trimFlag('  '), '');
  assert.equal(trimFlag(null), '');
  assert.equal(trimFlag(undefined), '');
});

test('classifyPrepState — IsRealItem 플래그 기준 (ItemNo 텍스트 아님 — spec §2.5)', () => {
  // 품목마스터에 없는 값 → 사양품번 미제공 (ItemNo에 '-'나 메모가 있어도 마찬가지)
  assert.equal(classifyPrepState({ IsRealItem: 0, PuCheck: null }), PREP_STATE.NO_ITEM);
  assert.equal(classifyPrepState({ IsRealItem: 0, PuCheck: '1' }), PREP_STATE.NO_ITEM);
  assert.equal(classifyPrepState({}), PREP_STATE.NO_ITEM);
  // 실존 품번 + 구매 미체크 → 구매 미조치 (실측 CP 미출하 1,176행)
  assert.equal(classifyPrepState({ IsRealItem: 1, PuCheck: null }), PREP_STATE.PU_PENDING);
  assert.equal(classifyPrepState({ IsRealItem: 1, PuCheck: '0 ' }), PREP_STATE.PU_PENDING);
  // 실존 품번 + 구매 체크됨 → 완료
  assert.equal(classifyPrepState({ IsRealItem: 1, PuCheck: '1' }), PREP_STATE.DONE);
  assert.equal(classifyPrepState({ IsRealItem: 1, PuCheck: '1 ' }), PREP_STATE.DONE);
});

test('pendingReasonFromItemNo — 품번 칸의 비-품번 텍스트 = 미확정 사유 (spec §2.5)', () => {
  // 실측값 그대로
  assert.equal(pendingReasonFromItemNo({ IsRealItem: 0, ItemNo: '600L "ㄴ" 사양無: 26.06.17.' }), '600L "ㄴ" 사양無: 26.06.17.');
  assert.equal(pendingReasonFromItemNo({ IsRealItem: 0, ItemNo: '샤시 사양 미정' }), '샤시 사양 미정');
  assert.equal(pendingReasonFromItemNo({ IsRealItem: 0, ItemNo: '하부: 25.09.24 ← 25.09.05.' }), '하부: 25.09.24 ← 25.09.05.');
  // 센티널 '-'(전역 33,514건)와 빈값은 사유가 아니다
  assert.equal(pendingReasonFromItemNo({ IsRealItem: 0, ItemNo: '-' }), '');
  assert.equal(pendingReasonFromItemNo({ IsRealItem: 0, ItemNo: ' - ' }), '');
  assert.equal(pendingReasonFromItemNo({ IsRealItem: 0, ItemNo: '' }), '');
  assert.equal(pendingReasonFromItemNo({ IsRealItem: 0, ItemNo: null }), '');
  // 실존 품번이면 사유가 아니라 품번이다
  assert.equal(pendingReasonFromItemNo({ IsRealItem: 1, ItemNo: 'FA310-0413A' }), '');
});

test('buildManageGroupName — 회의록 표기 "0201_제조" 재현', () => {
  assert.equal(buildManageGroupName('0201', '제조'), '0201_제조');
  assert.equal(buildManageGroupName('0413 ', '제조'), '0413_제조');
  assert.equal(buildManageGroupName('0201', null), '0201');
  assert.equal(buildManageGroupName(null, '제조'), '제조');
  assert.equal(buildManageGroupName(null, null), '');
});
