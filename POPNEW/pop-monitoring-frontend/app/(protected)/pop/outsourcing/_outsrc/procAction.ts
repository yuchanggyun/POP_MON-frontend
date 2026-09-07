import { WORK_STATUS } from './types';

/**
 * 공정 행의 버튼이 무엇을 해야 하는가.
 *
 * 왜 「재시작」을 따로 두나 — 운영 canary 에서 드러난 문제다.
 * 실적이 `작업완료` 여도 버튼이 「시작」으로 보였다. 서버는 재작업을 허용해야 하므로
 * 막지 않지만, 화면이 **미시작과 완료를 같은 말로 부르면** 현장이 끝난 공정을
 * 새로 시작하는 것으로 오해한다. 라벨로 구분한다.
 */
export type ProcAction = 'start' | 'end' | 'restart';

export function procAction(status: number | null | undefined): ProcAction {
  if (status === WORK_STATUS.RUNNING) return 'end';
  if (status === null || status === undefined) return 'start';
  // 완료·중단·자동종료·비가동 — 이미 한 번 돌았다
  return 'restart';
}

export const PROC_ACTION_LABEL: Record<ProcAction, string> = {
  start: '시작',
  end: '종료',
  restart: '재시작',
};

/**
 * 재시작은 **확인을 받는다.** 시작·종료는 현장에서 수없이 누르는 동작이라
 * 확인 대화를 붙이면 방해가 되지만, 재시작은 이미 끝난 공정을 다시 여는 것이라
 * 오조작의 대가가 다르다.
 */
export function needsConfirm(action: ProcAction): boolean {
  return action === 'restart';
}
