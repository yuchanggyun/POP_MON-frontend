import { describe, it, expect } from "vitest";
import { computeMaterialAmounts } from "./calc";

describe("computeMaterialAmounts", () => {
  it("부가세 미포함: 금액=수량×단가, 부가세=10%, 합계=금액+부가세", () => {
    expect(computeMaterialAmounts(2, 15000, false)).toEqual({
      curAmt: 30000,
      curVat: 3000,
      totalAmt: 33000,
    });
  });
  it("부가세 포함: 합계=수량×단가, 금액=합계/1.1, 부가세=차액(합계-금액 정합 보장)", () => {
    const r = computeMaterialAmounts(1, 11000, true);
    expect(r).toEqual({ curAmt: 10000, curVat: 1000, totalAmt: 11000 });
    expect(r.curAmt + r.curVat).toBe(r.totalAmt);
  });
  it("부가세율 오버라이드(0%): 부가세 0, 합계=금액", () => {
    expect(computeMaterialAmounts(3, 1000, false, 0)).toEqual({
      curAmt: 3000,
      curVat: 0,
      totalAmt: 3000,
    });
  });
  it("비수치 입력은 0으로 방어", () => {
    expect(computeMaterialAmounts(Number.NaN, 100, false)).toEqual({
      curAmt: 0,
      curVat: 0,
      totalAmt: 0,
    });
  });
});
