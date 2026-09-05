import { describe, it, expect } from "vitest";
import {
  zonePlanRowStyle,
  procRowStyle,
  workerRowStyle,
  chipStyle,
  CI,
  SELECT_ZONE_PLAN,
  SELECT_PROC,
} from "./lineTheme";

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
