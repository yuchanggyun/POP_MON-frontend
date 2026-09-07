import { describe, it, expect } from "vitest";
import {
  zonePlanRowStyle,
  procRowStyle,
  workerRowStyle,
  chipStyle,
  resolvePlanStatus,
  procStatusColorLine,
  CI,
  SELECT_ZONE_PLAN,
  SELECT_PROC,
  SELECT_ZONE_PLAN_BG,
  INFO, INFO_SOFT, SUCCESS, SUCCESS_SOFT, AMBER, AMBER_SOFT, DANGER_SOFT, WARN,
  LIST_ROW_SELECTED,
  CARD, CARD_HEADER, LINE_CARD, LINE_CODE, LINE_FACT, LINE_GO,
  PAGE, PAGE_TITLE_BAR, MODAL_SHELL, MODAL_HEADER, MODAL_BODY, MODAL_FOOTER,
  TOOLBAR, BADGE_SUCCESS, BADGE_NEUTRAL, PANEL, ALERT_ERROR,
} from "./lineTheme";
import { ERP_COLORS } from "../_lib/colors";

describe("lineTheme row/selection styles", () => {
  it("zonePlanRowStyle: 미선택 시 빈 스타일, 선택 시 인셋 4px + 배경", () => {
    expect(zonePlanRowStyle(false)).toEqual({});
    expect(zonePlanRowStyle(true)).toEqual({
      backgroundColor: "#FFF4EC",
      boxShadow: `inset 4px 0 0 ${SELECT_ZONE_PLAN}`,
    });
  });

  it("procRowStyle: 미선택 시 빈 스타일, 선택 시 인셋 4px + 배경(SS3 전용색)", () => {
    expect(procRowStyle(false)).toEqual({});
    expect(procRowStyle(true)).toEqual({
      backgroundColor: "#FFF1E9",
      boxShadow: `inset 4px 0 0 ${SELECT_PROC}`,
    });
  });

  it("workerRowStyle: 미선택 시 빈 스타일, 선택 시 CI 인셋 3px + 배경", () => {
    expect(workerRowStyle(false)).toEqual({});
    expect(workerRowStyle(true)).toEqual({
      backgroundColor: "#e6f2f0",
      boxShadow: `inset 3px 0 0 ${CI}`,
    });
  });

  it("chipStyle: 배경은 인자 그대로, 글자색은 항상 검정 고정", () => {
    expect(chipStyle("#74E993")).toEqual({ backgroundColor: "#74E993", color: "#000000" });
    expect(chipStyle("#F61D52")).toEqual({ backgroundColor: "#F61D52", color: "#000000" });
    expect(chipStyle("#7187EA")).toEqual({ backgroundColor: "#7187EA", color: "#000000" });
  });
});

// 결함2 — evdm_SPDPOPDailyWorkModelSerialQuery가 '중단'을 '공정이상'으로 승격하는 문제의
// 웹 재판정. SP 본문 실측·수치 근거는 lineTheme.ts 주석 참고.
describe("resolvePlanStatus (SS6 생산계획 재판정)", () => {
  it("공정이상 + HasProcError=1(진짜) → 라벨 유지, error 배경", () => {
    expect(resolvePlanStatus("공정이상", 1)).toEqual({
      label: "공정이상",
      bg: ERP_COLORS.error,
    });
  });

  it("공정이상 + HasProcError=0(가짜=중단 승격분) → 중단으로 재표기, notStarted 배경", () => {
    expect(resolvePlanStatus("공정이상", 0)).toEqual({
      label: "중단",
      bg: ERP_COLORS.notStarted,
    });
  });

  it("공정이상 + HasProcError 미지정(값이 없으면 진짜라고 확인된 것이 아니므로 안전하게 중단 취급)", () => {
    expect(resolvePlanStatus("공정이상", undefined)).toEqual({
      label: "중단",
      bg: ERP_COLORS.notStarted,
    });
    expect(resolvePlanStatus("공정이상", null)).toEqual({
      label: "중단",
      bg: ERP_COLORS.notStarted,
    });
  });

  it("공정이상이 아닌 라벨은 그대로 두고 기존 planRowColor 매핑을 쓴다(현행 그대로)", () => {
    expect(resolvePlanStatus("작업중", 0)).toEqual({ label: "작업중", bg: ERP_COLORS.working });
    expect(resolvePlanStatus("완료", 0)).toEqual({ label: "완료", bg: ERP_COLORS.done });
    expect(resolvePlanStatus("부분진행", 1)).toEqual({
      label: "부분진행",
      bg: ERP_COLORS.partial,
    });
  });

  it("라벨 없음 → null(칩 미표시, 기존 동작과 동일)", () => {
    expect(resolvePlanStatus(null, 0)).toBeNull();
    expect(resolvePlanStatus(undefined, 1)).toBeNull();
    expect(resolvePlanStatus("", 0)).toBeNull();
  });
});

describe("procStatusColorLine (SS3 공정 — SP가 이미 중단/공정이상을 구분해 준다)", () => {
  it("중단 → notStarted(노랑)", () => {
    expect(procStatusColorLine(2000278002, "중단")).toEqual({ bg: ERP_COLORS.notStarted });
  });

  it("공정이상 → error(빨강)", () => {
    expect(procStatusColorLine(2000278002, "공정이상")).toEqual({ bg: ERP_COLORS.error });
  });

  it("그 외 상태는 기존 procStatusCellColor 매핑을 그대로 쓴다(현행 그대로)", () => {
    expect(procStatusColorLine(2000278001, "작업중")).toEqual({ bg: ERP_COLORS.working });
    expect(procStatusColorLine(2000278004, "완료")).toEqual({ bg: ERP_COLORS.done });
    expect(procStatusColorLine(null, null)).toEqual({ bg: ERP_COLORS.notStarted });
  });
});

describe("KSDS 피드백 토큰 (§2.3.5 흡수표)", () => {
  it("KSDS ks-tokens.css:48-51 값과 정확히 일치한다", () => {
    expect(INFO).toBe("#1e5fa8");
    expect(INFO_SOFT).toBe("#eaf2fb");
    expect(SUCCESS).toBe("#1a7a4a");
    expect(SUCCESS_SOFT).toBe("#e7f4ed");
    expect(AMBER).toBe("#8a5a00");
    expect(AMBER_SOFT).toBe("#fdf3e7");
    expect(DANGER_SOFT).toBe("#fbeeed");
  });

  it("AMBER 와 WARN 은 다른 색이다 — WARN 은 KSDS 의 danger", () => {
    // KSDS --ks-warn(#8a5a00, 앰버) ≠ --ks-danger(#b3261e). 섞으면 라인 5종이 바뀐다.
    expect(AMBER).not.toBe(WARN);
    expect(WARN).toBe("#b3261e");
  });
});

describe("R4 Critical C-1 — 선택 표시는 배경 치환이 아니라 인셋 바", () => {
  it("LIST_ROW_SELECTED 는 ERP 원본 선택색(#FFC4A5, 대비 1.42)을 쓰지 않는다", () => {
    expect(LIST_ROW_SELECTED.toLowerCase()).not.toContain("ffc4a5");
    expect(LIST_ROW_SELECTED.toLowerCase()).not.toContain("fdc2a7");
  });

  it("LIST_ROW_SELECTED 는 교정색 #7a3c0c 인셋 바를 쓴다(대비 7.83)", () => {
    expect(LIST_ROW_SELECTED).toContain("shadow-[inset_4px_0_0_#7a3c0c]");
    expect(LIST_ROW_SELECTED).toContain(SELECT_ZONE_PLAN_BG.replace("#", ""));
  });
});

describe("Tailwind 정적 스캔 제약 (KSDS §2.2 구현 함정)", () => {
  it("클래스 상수는 템플릿 보간 자리(${)를 남기지 않는다", () => {
    // `text-[${SUB}]` 형태는 Tailwind 가 못 읽어 색이 조용히 사라진다.
    for (const [name, cls] of Object.entries({
      CARD, CARD_HEADER, LINE_CARD, LINE_CODE, LINE_FACT, LINE_GO,
      PAGE, PAGE_TITLE_BAR, MODAL_SHELL, MODAL_HEADER, MODAL_BODY, MODAL_FOOTER,
      TOOLBAR, BADGE_SUCCESS, BADGE_NEUTRAL, PANEL, ALERT_ERROR, LIST_ROW_SELECTED,
    })) {
      expect(`${name}: ${cls}`).not.toContain("${");
    }
  });
});
