import { describe, it, expect } from "vitest";
import { LINE_PROFILES, LINE_ORDER } from "./lineProfiles";

describe("LINE_PROFILES", () => {
  it("5개 라인, 순서 고정", () => {
    expect(LINE_ORDER).toEqual(["fe", "cp-assy", "cp-fab", "rd", "at"]);
  });
  it("factUnit 정본: fe=3 cp=2 rd=6 at=4", () => {
    expect(LINE_PROFILES.fe.factUnit).toBe(3);
    expect(LINE_PROFILES["cp-assy"].factUnit).toBe(2);
    expect(LINE_PROFILES["cp-fab"].factUnit).toBe(2);
    expect(LINE_PROFILES.rd.factUnit).toBe(6);
    expect(LINE_PROFILES.at.factUnit).toBe(4);
  });
  it("path = /pop/work-entry/<key>", () => {
    for (const k of LINE_ORDER) expect(LINE_PROFILES[k].path).toBe(`/pop/work-entry/${k}`);
  });
  it("부서 번호는 프론트에 두지 않는다", () => {
    for (const k of LINE_ORDER) expect(LINE_PROFILES[k]).not.toHaveProperty("depts");
  });
});
