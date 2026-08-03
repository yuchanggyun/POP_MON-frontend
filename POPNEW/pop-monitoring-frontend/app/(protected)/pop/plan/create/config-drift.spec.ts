import { describe, it, expect } from 'vitest';
import config from '../../../../../screen-config/pop-meta/plan-create.json';
import { ScreenConfig } from '../../_meta-crud/types';

const screen = config as unknown as ScreenConfig;

// Important-1: 화면9(2003590) 일정변경 액션 2종(일괄/개별)은 recon §4-C에서 실테이블 UPDATE로 재분류됐다
// (evdm_SPDPOPProcPlanResultUpdate / evdm_SPDPOPProcPlanResultChkProcUpdate). config 재추출 시 이 재분류가
// 조용히 "query"로 원복되면 쓰기 게이트 판단이 틀어진다 — 이 테스트가 그 드리프트를 잡는다.
const WRITE_SP_NAMES = new Set([
  'evdm_SPDPOPProcPlanResultUpdate',
  'evdm_SPDPOPProcPlanResultChkProcUpdate',
]);

describe('화면9 plan-create.json — kind:"write" 드리프트 방어', () => {
  it('WRITE_SP_NAMES를 스텝으로 포함하는 액션은 kind===write여야 한다', () => {
    const writeActions = screen.actions.filter((a) => a.steps.some((s) => WRITE_SP_NAMES.has(s.sp)));
    expect(writeActions.length).toBeGreaterThan(0);
    writeActions.forEach((a) => expect(a.kind).toBe('write'));
  });
});
