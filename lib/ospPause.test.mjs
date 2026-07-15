import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sessionState, actualWorkMinutes, buildPauseInsert, buildPauseClose, PAUSE_REASONS } from './ospPause.mjs';

test('sessionState: 완료/일시중단/진행중', () => {
  assert.equal(sessionState({ EndTime: '2026-07-15T10:00:00' }, []), 'done');
  assert.equal(sessionState({ EndTime: null }, [{ PauseStart: 'x', PauseEnd: null }]), 'paused');
  assert.equal(sessionState({ EndTime: null }, [{ PauseStart: 'x', PauseEnd: 'y' }]), 'active');
  assert.equal(sessionState({ EndTime: null }, []), 'active');
});

test('actualWorkMinutes: 중단 차감 (09:00~10:30, 중단 12m) = 78분', () => {
  const s = { StartTime: '2026-07-15T09:00:00', EndTime: '2026-07-15T10:30:00' };
  const p = [{ PauseStart: '2026-07-15T09:20:00', PauseEnd: '2026-07-15T09:32:00' }];
  assert.equal(actualWorkMinutes(s, p), 90 - 12);
});

test('actualWorkMinutes: 미종료면 now 기준, 하한 0', () => {
  const now = new Date('2026-07-15T09:30:00');
  assert.equal(actualWorkMinutes({ StartTime: '2026-07-15T09:00:00', EndTime: null }, [], now), 30);
  const s = { StartTime: '2026-07-15T09:00:00', EndTime: '2026-07-15T09:10:00' };
  assert.equal(actualWorkMinutes(s, [{ PauseStart: '2026-07-15T09:00:00', PauseEnd: '2026-07-15T09:30:00' }]), 0);
});

test('buildPauseInsert/Close: 파라미터화', () => {
  const i = buildPauseInsert({ logSeq: 5, pauseStart: '2026-07-15T12:00:00', reason: '점심' });
  assert.match(i.text, /INSERT INTO EVDM_TPDOSPWorkLogPause/);
  assert.equal(i.inputs.find(x => x.name === 'Reason').value, '점심');
  assert.equal(i.inputs.find(x => x.name === 'LogSeq').value, 5);
  const c = buildPauseClose({ logSeq: 5, pauseEnd: '2026-07-15T13:00:00' });
  assert.match(c.text, /PauseEnd IS NULL/);
});

test('PAUSE_REASONS 고정목록', () => {
  assert.deepEqual(PAUSE_REASONS, ['점심', '휴식', '타작업', '퇴근', '기타']);
});
