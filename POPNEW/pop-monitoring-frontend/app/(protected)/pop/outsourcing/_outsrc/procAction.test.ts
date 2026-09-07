import { describe, it, expect } from 'vitest';
import { PROC_ACTION_LABEL, needsConfirm, procAction } from './procAction';
import { WORK_STATUS } from './types';

/**
 * 버튼이 무엇을 하는지의 판정.
 *
 * 운영 canary 에서 실적이 `작업완료` 인데도 버튼이 「시작」으로 보였다.
 * 서버는 재작업을 허용해야 하므로 막지 않는다 — 구분은 화면의 몫이다.
 */
describe('procAction — 상태별 버튼 동작', () => {
  it('미시작(null/undefined)은 시작', () => {
    expect(procAction(null)).toBe('start');
    expect(procAction(undefined)).toBe('start');
    expect(PROC_ACTION_LABEL[procAction(null)]).toBe('시작');
  });

  it('작업중은 종료', () => {
    expect(procAction(WORK_STATUS.RUNNING)).toBe('end');
    expect(PROC_ACTION_LABEL[procAction(WORK_STATUS.RUNNING)]).toBe('종료');
  });

  it('🔴 이미 한 번 돈 상태는 전부 재시작 — 「시작」으로 부르지 않는다', () => {
    for (const s of [
      WORK_STATUS.DONE,
      WORK_STATUS.STOPPED,
      WORK_STATUS.AUTO_END,
      WORK_STATUS.IDLE,
    ]) {
      expect(procAction(s)).toBe('restart');
      expect(PROC_ACTION_LABEL[procAction(s)]).toBe('재시작');
    }
  });

  it('모르는 상태 코드도 재시작으로 본다 — 미시작으로 오인하지 않는다', () => {
    // 상태 값이 있다는 것은 이미 실적행이 생겼다는 뜻이다
    expect(procAction(999999)).toBe('restart');
    expect(procAction(0)).toBe('restart');
  });

  it('재시작만 확인을 받는다 — 시작·종료는 현장에서 수없이 누른다', () => {
    expect(needsConfirm('restart')).toBe(true);
    expect(needsConfirm('start')).toBe(false);
    expect(needsConfirm('end')).toBe(false);
  });

  it('라벨은 세 가지뿐이다', () => {
    expect(Object.values(PROC_ACTION_LABEL).sort()).toEqual(
      ['시작', '재시작', '종료'].sort(),
    );
  });
});
