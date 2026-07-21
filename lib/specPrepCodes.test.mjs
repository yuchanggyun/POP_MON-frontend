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

import {
  PREP_STATUS, prepStatusLabel, diffPrepFields, assemblePendingChain,
} from './specPrepCodes.mjs';

test('PREP_STATUS — spec §3.3 상태코드 6종', () => {
  const map = Object.fromEntries(PREP_STATUS.map((s) => [s.value, s.label]));
  assert.equal(map[10], '미착수');
  assert.equal(map[20], '협의중');
  assert.equal(map[30], '검토중');
  assert.equal(map[40], '확정');
  assert.equal(map[50], '배포완료');
  assert.equal(map[90], '보류');
});

test('prepStatusLabel — 코드→라벨, 미지정/미정의는 빈 문자열', () => {
  assert.equal(prepStatusLabel(30), '검토중');
  assert.equal(prepStatusLabel('30'), '검토중');
  assert.equal(prepStatusLabel(null), '');
  assert.equal(prepStatusLabel(0), '');
  assert.equal(prepStatusLabel(999), '');
});

test('diffPrepFields — 바뀐 필드만, 값은 문자열 정규화', () => {
  const oldRow = { PrepStatus: 20, PendingReason: '확인중', ReplyNote: '', OwnerUserSeq: null, DueDate: '' };
  const newRow = { PrepStatus: 30, PendingReason: '확인중', ReplyNote: '7/21 회신', OwnerUserSeq: 603, DueDate: '20260721' };
  const d = diffPrepFields(oldRow, newRow);
  const byField = Object.fromEntries(d.map((x) => [x.field, x]));
  assert.equal(d.length, 4); // PrepStatus, ReplyNote, OwnerUserSeq, DueDate (PendingReason 동일→제외)
  assert.deepEqual(byField.PrepStatus, { field: 'PrepStatus', oldValue: '20', newValue: '30' });
  assert.deepEqual(byField.ReplyNote, { field: 'ReplyNote', oldValue: '', newValue: '7/21 회신' });
  assert.deepEqual(byField.OwnerUserSeq, { field: 'OwnerUserSeq', oldValue: '', newValue: '603' });
  assert.equal(byField.PendingReason, undefined);
});

test('diffPrepFields — 신규 행(oldRow 없음)은 비어있지 않은 값만 기록', () => {
  const d = diffPrepFields(null, { PrepStatus: 30, PendingReason: '검토중', ReplyNote: '', OwnerUserSeq: null, DueDate: '' });
  const fields = d.map((x) => x.field).sort();
  assert.deepEqual(fields, ['PendingReason', 'PrepStatus']);
});

test('assemblePendingChain — 날짜.내용 을 최신순 ← 로 (동일내용 연속 dedup)', () => {
  const rows = [
    { NewValue: '탑재 검토中', ChangeDateTime: '2026-06-17T09:00:00Z' },
    { NewValue: '현지 사양 변경 확인中', ChangeDateTime: '2026-05-27T09:00:00Z' },
    { NewValue: '', ChangeDateTime: '2026-05-01T09:00:00Z' }, // 빈값 제외
  ];
  assert.equal(assemblePendingChain(rows), '26.06.17. 탑재 검토中 ← 26.05.27. 현지 사양 변경 확인中');
});

test('assemblePendingChain — 빈 배열은 빈 문자열', () => {
  assert.equal(assemblePendingChain([]), '');
});

test('assemblePendingChain — UTC 기준 날짜(타임라인 slice(0,10)과 일치, 로컬TZ 무관)', () => {
  // 2026-06-17T20:00:00Z = KST 2026-06-18 05:00. UTC 기준이므로 26.06.17. 이어야 타임라인과 일치
  const rows = [{ NewValue: '검토중', ChangeDateTime: '2026-06-17T20:00:00Z' }];
  assert.equal(assemblePendingChain(rows), '26.06.17. 검토중');
});
