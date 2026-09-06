// app/(protected)/pop/work-entry/_lib/planStatus.ts
// 결함2 재판정 공용 모듈 — SP(evdm_SPDPOPDailyWorkModelSerialQuery)가 정상적인 '중단'을
// '공정이상'으로 승격하는 문제를 웹에서 되돌린다.
//
// 원래 라인 전용 페이지(_line/lineTheme.ts)에만 있던 로직이다. 통합 페이지
// (_components/grids.tsx가 쓰는 PlanGrid/ProcGrid)와 발주 페이지(Client.tsx 공유)에도
// 같은 문제가 그대로 노출되고 있어 2026-09-06 사용자 지시로 이 공용 모듈로 옮겼다.
// 라인·통합 두 소비자가 이 모듈 하나에서 나오는 규칙을 쓰므로 판정 기준이 서로 어긋날 수
// 없다 — _line/lineTheme.ts는 아래 두 함수를 그대로 재노출(re-export)해서 쓴다(중복 정의 금지).
//
// 원인(.206 SP 본문 실측, evdm_SPDPOPDailyWorkModelSerialQuery 169~170행, 2026-09-06
// READ-ONLY): 계획별 종합 상태를
//   WHEN SUM(CASE WHEN ProcStatus IN ('공정이상','중단') THEN 1 ELSE 0 END) > 0 THEN '공정이상'
// 로 계산한다 — 공정 하나라도 '중단'이면 계획 전체가 '공정이상'으로 뜬다.
// 실측(최근 1년, FE=FactUnit 3): 진짜 공정이상(EVDM_TPDPOPDailyWorker.ProcErrorYN=1) 1건 vs
// 중단 7,071건 / 전체 8,881건(표본 FE202601010023 등, 구역2 FE_아웃트리거 43계획 중 26건 동일 패턴).
// 운영 SP는 고치지 않고(수정 금지) 웹에서만 되돌린다 — 백엔드가 PopWorkEntryProcRepository.
// fetchPlans에서 실제 ProcErrorYN=1 존재 여부(HasProcError)를 별도 집계해 붙여준다
// (2026-09-06부터 line 지정 여부와 무관하게 항상 붙는다 — 라인/통합/발주 페이지 공통).
// 아래 두 함수가 그 값으로 라벨·색을 재판정하는 순수 함수다.

import { ERP_COLORS, planRowColor, procStatusCellColor } from "./colors";

/**
 * SS6(생산계획) 행의 재판정 상태 — PlanGrid(통합/발주)·PlanGridLine(라인) 공용.
 * WorkStatusName이 '공정이상'인데 HasProcError가 1이 아니면(0/null/undefined 전부 포함,
 * 즉 "진짜 에러라고 확인되지 않은 모든 경우") 실제로는 정상적인 '중단'이므로 라벨을 '중단'으로
 * 낮추고 색도 ERP_COLORS.notStarted(미진행과 같은 노랑)로 낮춘다 — ERP 정본 6색 밖의 색은
 * 새로 만들지 않는다. HasProcError=1(진짜 공정이상 확인)이면 라벨·색 모두 그대로 둔다.
 * '공정이상' 외의 라벨(작업중/부분진행/완료/미진행 등)은 손대지 않고 기존 planRowColor
 * 매핑을 그대로 쓴다("그 외는 현행 그대로").
 */
export function resolvePlanStatus(
  workStatusName: string | null | undefined,
  hasProcError: 0 | 1 | null | undefined,
): { label: string; bg: string } | null {
  if (!workStatusName) return null;
  if (workStatusName === "공정이상" && hasProcError !== 1) {
    return { label: "중단", bg: ERP_COLORS.notStarted };
  }
  return { label: workStatusName, bg: planRowColor(workStatusName).bg };
}

/**
 * SS3(공정) 행의 상태 색 — ProcGrid(통합/발주)·ProcGridLine(라인) 공용. 이 표는
 * evdm_SPDPOPDailyWorkProcQuery_AT가 행 단위로 이미 '중단'(WorkStatus=2000278002, 3순위)과
 * '공정이상'(ProcErrorYN=1, 1순위)을 서로 다른 라벨로 구분해 준다(SP 본문 127~146행 실측)
 * — 계획 레벨처럼 승격되지 않는다. 그래서 라벨은 그대로 두고(재판정 불필요) 색만 새 규칙으로
 * 맞춘다: 중단=notStarted(노랑), 공정이상=error(빨강). 그 외 상태는 기존 procStatusCellColor
 * 매핑을 그대로 쓴다.
 */
export function procStatusColorLine(
  workStatus: number | null | undefined,
  workStatusName: string | null | undefined,
): { bg: string } {
  if (workStatusName === "중단") return { bg: ERP_COLORS.notStarted };
  if (workStatusName === "공정이상") return { bg: ERP_COLORS.error };
  return { bg: procStatusCellColor(workStatus, workStatusName).bg };
}
