// app/(protected)/pop/work-entry/_lib/colors.ts
// 원화면 Lua 색상 규칙 (OLE 색상 → RGB 실측 변환, PgmSeq 2003741)

export const ERP_COLORS = {
  /** 작업중 (WorkStatus 2000278001) — Lua -9115245 */
  working: "#74E993",
  /** 중단/공정이상 (2000278002 / ProcErrorYN) — Lua -647854 */
  error: "#F61D52",
  /** 부분진행 — Lua -2363661 */
  partial: "#DBEEF3",
  /** 완료/자동종료 (2000278004/3) — Lua -9336854 */
  done: "#7187EA",
  /** 미진행 — Lua -78773 */
  notStarted: "#FECC4B",
  /** 기본 셀 배경 — Lua -657929 */
  cellDefault: "#F5F5F7",
  /** 선택 행 (SS1/SS6) — Lua -15195 */
  selected: "#FFC4A5",
  /** 선택 행 (SS3) — Lua -146777 */
  selectedProc: "#FDC2A7",
  /** CompleteYN=1 글자색 — Lua -16776961 */
  completeFore: "#0000FF",
} as const;

/** SS6(생산계획) 행 전체 배경색 — Lua getRowColor(WorkStatusName) */
export function planRowColor(workStatusName: string | null | undefined): {
  bg: string;
  fg: string;
} {
  switch (workStatusName) {
    case "작업중":
      return { bg: ERP_COLORS.working, fg: "#000000" };
    case "공정이상":
    case "중단":
      return { bg: ERP_COLORS.error, fg: "#FFFFFF" };
    case "부분진행":
      return { bg: ERP_COLORS.partial, fg: "#000000" };
    case "작업완료":
    case "완료":
      return { bg: ERP_COLORS.done, fg: "#000000" };
    default:
      return { bg: ERP_COLORS.cellDefault, fg: "#000000" };
  }
}

/** SS3(공정) 진행상태 셀 배경색 — Lua SS6Click #9 (WorkStatus 코드 기준) */
export function procStatusCellColor(
  workStatus: number | null | undefined,
  workStatusName: string | null | undefined,
): { bg: string; fg: string } {
  switch (workStatus) {
    case 2000278001:
      return { bg: ERP_COLORS.working, fg: "#000000" };
    case 2000278002:
      return { bg: ERP_COLORS.error, fg: "#FFFFFF" };
    case 2000278004:
      return workStatusName === "부분진행"
        ? { bg: ERP_COLORS.partial, fg: "#000000" }
        : { bg: ERP_COLORS.done, fg: "#000000" };
    case 2000278003:
      return { bg: ERP_COLORS.done, fg: "#000000" };
    default:
      // WorkStatus null/0 = 미진행
      if (workStatusName === "공정이상")
        return { bg: ERP_COLORS.error, fg: "#FFFFFF" };
      return { bg: ERP_COLORS.notStarted, fg: "#000000" };
  }
}
