import { describe, expect, it } from "vitest";
import { formatCell, formatCount } from "./format";

describe("formatCell", () => {
  it("null/undefined는 빈 문자열", () => {
    expect(formatCell(null)).toBe("");
    expect(formatCell(undefined)).toBe("");
  });

  it("문자열은 그대로", () => {
    expect(formatCell("A-1000")).toBe("A-1000");
  });

  it("숫자는 천단위 구분자 없이 — ID에 콤마가 붙으면 오독한다", () => {
    expect(formatCell(1234)).toBe("1234");
    expect(formatCell(0)).toBe("0");
  });

  it("★ UTC datetime을 로컬 변환하지 않는다 (날짜 하루 밀림 회귀 방지)", () => {
    // `new Date('2026-07-29T00:00:00.000Z').toLocaleDateString()` 는 KST(+9)에서 07-29가 되지만,
    // 반대 방향(음수 오프셋 환경)에서는 07-28로 밀린다. 문자열을 자르면 어느 환경에서도 같다.
    expect(formatCell("2026-07-29T00:00:00.000Z")).toBe("2026-07-29");
  });

  it("자정이 아니면 시:분까지 보존", () => {
    expect(formatCell("2026-07-29T13:26:49.000Z")).toBe("2026-07-29 13:26");
  });

  it("boolean은 Y/빈칸 (IsDeletable 표시용)", () => {
    expect(formatCell(true)).toBe("Y");
    expect(formatCell(false)).toBe("");
  });

  it("객체는 '[object Object]'로 뭉개지 않고 빈 문자열", () => {
    expect(formatCell({ a: 1 })).toBe("");
  });
});

describe("formatCount", () => {
  it("행수는 천단위 구분자를 붙인다", () => {
    expect(formatCount(197361)).toBe("197,361");
  });
});
