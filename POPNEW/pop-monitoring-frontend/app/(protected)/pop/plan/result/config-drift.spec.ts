import { describe, it, expect } from 'vitest';
import config from '../../../../../screen-config/pop-meta/plan-result.json';

describe('화면10 config drift', () => {
  it('ResultUpdate 액션 kind=write(재추출 시 query 원복되면 여기서 잡힌다 — recon §4 direct 쓰기 판정 보존)', () => {
    const actions = (config as { actions: { kind: string; steps: { sp: string }[] }[] }).actions;
    const upd = actions.find((a) => a.steps.some((s) => s.sp === 'evdm_SPDPOPProcPlanResultUpdate'));
    expect(upd?.kind).toBe('write');
  });
  it('grids[0]=SSNew 25컬럼(위치 인덱스 가드 — 화면9 나노지적 반영)', () => {
    const g = (config as { grids: { name: string; columns: unknown[] }[] }).grids[0];
    expect(g.name).toBe('SSNew');
    expect(g.columns).toHaveLength(25);
  });
});
