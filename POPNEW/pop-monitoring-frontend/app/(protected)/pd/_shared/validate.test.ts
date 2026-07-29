import { describe, expect, it } from "vitest";
import {
  buildParams,
  missingRequired,
  requireAnyOfSatisfied,
} from "./validate";
import type { FieldSpec } from "./types";

const FIELDS: FieldSpec[] = [
  { name: "itemNo", label: "품번", kind: "text", required: true },
  { name: "spec", label: "규격", kind: "text" },
  { name: "factUnit", label: "생산사업장", kind: "int" },
];

describe("missingRequired", () => {
  it("필수가 비면 잡는다", () => {
    expect(missingRequired(FIELDS, {}).map((f) => f.name)).toEqual(["itemNo"]);
  });

  it("공백만 입력한 것은 비어 있는 것으로 본다", () => {
    expect(missingRequired(FIELDS, { itemNo: "   " }).map((f) => f.name)).toEqual([
      "itemNo",
    ]);
  });

  it("채워지면 통과", () => {
    expect(missingRequired(FIELDS, { itemNo: "A-1" })).toEqual([]);
  });
});

describe("requireAnyOfSatisfied", () => {
  it("제약이 없으면 항상 통과", () => {
    expect(requireAnyOfSatisfied({}, {})).toBe(true);
    expect(requireAnyOfSatisfied({ requireAnyOf: [] }, {})).toBe(true);
  });

  it("★ 5402: 조건이 하나도 없으면 막는다 (DB 30초 타임아웃 방지)", () => {
    expect(
      requireAnyOfSatisfied({ requireAnyOf: ["factUnit", "itemNo"] }, {}),
    ).toBe(false);
  });

  it("하나라도 채워지면 통과", () => {
    expect(
      requireAnyOfSatisfied({ requireAnyOf: ["factUnit", "itemNo"] }, {
        itemNo: "A-1",
      }),
    ).toBe(true);
  });

  it("공백만 넣은 것으로는 통과하지 못한다", () => {
    expect(
      requireAnyOfSatisfied({ requireAnyOf: ["factUnit"] }, { factUnit: "  " }),
    ).toBe(false);
  });
});

describe("buildParams", () => {
  it("빈 값은 아예 싣지 않는다 (백엔드가 미지정=조건 미적용으로 해석)", () => {
    const p = buildParams(FIELDS, { itemNo: "A-1", spec: "", factUnit: "  " });
    expect(p.toString()).toBe("itemNo=A-1");
  });

  it("spec에 선언되지 않은 값은 전송하지 않는다", () => {
    const p = buildParams(FIELDS, { itemNo: "A-1", hacked: "1" });
    expect(p.get("hacked")).toBeNull();
  });

  it("앞뒤 공백은 잘라서 보낸다", () => {
    const p = buildParams(FIELDS, { itemNo: " A-1 " });
    expect(p.get("itemNo")).toBe("A-1");
  });
});
