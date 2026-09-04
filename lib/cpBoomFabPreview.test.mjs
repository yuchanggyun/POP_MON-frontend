// lib/cpBoomFabPreview.test.mjs — C-1(리뷰 cpw3-task-2-review.md) red-green 근거.
// 픽스 이전에는 canRegister 가 preview.ok===true 만 확인해 아래 케이스 전부에서 무효화되지 않고
// 통과했다(옛 dry-run 이 다른 입력·다른 대상의 실쓰기를 승인). previewKeyOf/isPreviewValid 도입 후
// "지금 입력의 서명"이 다르면 무효가 됨을 이 테스트로 고정한다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { previewKeyOf, isPreviewValid, withPreviewKey } from './cpBoomFabPreview.mjs';

function dryRunOk(action, payload) {
  return withPreviewKey({ ok: true, dryRun: true, rows: [] }, action, payload);
}

test('같은 payload → 유효(등록 가능)', () => {
  const payload = { seq: 501, serialFrom: '0001', serialTo: '0001' };
  const preview = dryRunOk('serials', payload);
  assert.equal(isPreviewValid(preview, 'serials', payload), true);
});

test('호기 To 변경(C-1a) → 무효', () => {
  const payload = { seq: 501, serialFrom: '0001', serialTo: '0001' };
  const preview = dryRunOk('serials', payload);
  const changed = { ...payload, serialTo: '0050' };
  assert.equal(isPreviewValid(preview, 'serials', changed), false);
});

test('기종 변경(modelSeq 포함 payload) → 무효', () => {
  const payload = { modelSeq: 100, boomCode: 'CP56CXN-BOOM', modelName: 'CP56CXN', stdMap: { S01: 1 } };
  const preview = dryRunOk('setCreate', payload);
  const changed = { ...payload, modelSeq: 200, boomCode: 'CP38RZ2-BOOM', modelName: 'CP38RZ2' };
  assert.equal(isPreviewValid(preview, 'setCreate', changed), false);
});

test('세트 재생성으로 Seq 변경(C-1b) → 무효 — 옛 세트의 미리보기가 새 세트 커밋을 승인하지 않는다', () => {
  const payload = { seq: 501, serialFrom: '0001', serialTo: '0010' };
  const preview = dryRunOk('serials', payload);
  const afterRecreate = { ...payload, seq: 777 }; // 세트 삭제 후 재생성 → 새 Seq
  assert.equal(isPreviewValid(preview, 'serials', afterRecreate), false);
});

test('키 순서만 다른 동일 payload → 유효(안정 서명, 객체 키 순서 무관)', () => {
  const payloadA = { modelSeq: 100, boomCode: 'CP56CXN-BOOM', modelName: 'CP56CXN', stdMap: { S01: 1, S02: 2 } };
  const payloadB = { stdMap: { S02: 2, S01: 1 }, modelName: 'CP56CXN', boomCode: 'CP56CXN-BOOM', modelSeq: 100 };
  assert.equal(previewKeyOf('setCreate', payloadA), previewKeyOf('setCreate', payloadB));
  const preview = dryRunOk('setCreate', payloadA);
  assert.equal(isPreviewValid(preview, 'setCreate', payloadB), true);
});

test('null/undefined preview → 무효', () => {
  const payload = { boomCode: 'CP56CXN-BOOM', modelName: 'CP56CXN' };
  assert.equal(isPreviewValid(null, 'items', payload), false);
  assert.equal(isPreviewValid(undefined, 'items', payload), false);
});

test('previewKey 없는 preview(레거시/수동조작 방지) → 무효', () => {
  const payload = { boomCode: 'CP56CXN-BOOM', modelName: 'CP56CXN' };
  assert.equal(isPreviewValid({ ok: true, dryRun: true, rows: [] }, 'items', payload), false);
});

test('ok:false 또는 dryRun:false 응답에는 previewKey 를 붙이지 않는다(withPreviewKey)', () => {
  const payload = { boomCode: 'CP56CXN-BOOM', modelName: 'CP56CXN' };
  const failed = withPreviewKey({ ok: false, code: 'NO_QUERY_ROWS' }, 'items', payload);
  assert.equal(failed.previewKey, undefined);
  const committed = withPreviewKey({ ok: true, dryRun: false, rows: [] }, 'items', payload);
  assert.equal(committed.previewKey, undefined);
});

test('숫자와 동일값 문자열은 서로 다른 서명(타입까지 반영)', () => {
  assert.notEqual(previewKeyOf('serials', { seq: 1 }), previewKeyOf('serials', { seq: '1' }));
});
