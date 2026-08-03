import { describe, it, expect } from 'vitest';
import config from '../../../../../screen-config/pop-meta/plan-create.json';
import { ScreenConfig } from '../../_meta-crud/types';
import { EDITABLE_DETAIL_DATE_FIELDS } from './behaviors';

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

// N4: Critical-2 재발 감지 — withEditableDetailDates가 오버라이드하는 필드 집합(EDITABLE_DETAIL_DATE_FIELDS)이
// 실제 config SSNew2(grids[1])에서 cellType===6(일시, 엔진이 표시전용 강제)인 필드 집합과 정확히 일치해야 한다.
// 재추출로 SrtDate/EndDate의 cellType이 바뀌거나 새 cellType-6 필드가 추가/제거되면 이 테스트가 잡는다
// (오버라이드 대상이 실제보다 좁으면 새 날짜 필드가 여전히 표시전용으로 남고, 넓으면 이미 편집 가능한
// 필드를 불필요하게 덮어쓴다).
describe('화면9 plan-create.json — SSNew2 cellType 6 ↔ withEditableDetailDates 드리프트 방어(N4)', () => {
  it('SSNew2(grids[1])의 cellType===6 필드 집합 === EDITABLE_DETAIL_DATE_FIELDS', () => {
    const g1 = screen.grids[1];
    const cellType6Fields = new Set(g1.columns.filter((c) => c.cellType === 6).map((c) => c.dataField));
    expect(cellType6Fields).toEqual(EDITABLE_DETAIL_DATE_FIELDS);
  });
});
