// app/(protected)/monit/dr/_lib/constants.ts
//
// DR(드릴)사업부 모니터링 상수.
//
// ⚠ 표기가 둘이다 — ERP 자체가 그렇다.
//   · 사업장 코드는 `RD` (FactUnit 6 / BizUnit 7). 예: /pop/work-entry/rd
//   · POP 수순공정 이름은 `DR_TH_*` 이고 현업도 "DR사업부"라 부른다.
//   화면 경로·라벨은 DR 로 통일하고, factUnit 값만 사업장 코드를 따른다.

/** 생산사업장 RD. _TDAFactUnit.FactUnit = 6 */
export const DR_FACT_UNIT = 6 as const;

/** TopBar 부제 */
export const DR_SUBTITLE = "DR 조립 라인";
