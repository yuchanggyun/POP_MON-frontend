import { describe, expect, it } from "vitest";
import { columnsFromConfig, resolveColumns } from "./columns";
import baseProcess from "../../../../screen-config/pd-meta/pd-base-process.json";

describe("columnsFromConfig", () => {
  it("원본 hidden 컬럼은 기본적으로 제외한다", () => {
    const cols = columnsFromConfig(baseProcess);
    // ProcSeq는 config에서 hidden: true (공정내부코드)
    expect(cols.some((c) => c.key === "ProcSeq")).toBe(false);
    expect(cols.some((c) => c.key === "ProcName")).toBe(true);
  });

  it("includeHidden=true면 hidden도 포함", () => {
    const cols = columnsFromConfig(baseProcess, undefined, true);
    expect(cols.some((c) => c.key === "ProcSeq")).toBe(true);
  });

  it("캡션은 원본 화면의 한글 컬럼명을 쓴다", () => {
    const cols = columnsFromConfig(baseProcess);
    expect(cols.find((c) => c.key === "ProcName")?.caption).toBe("공정명");
  });

  it("cellType 1(숫자)은 우측 정렬", () => {
    const cols = columnsFromConfig(baseProcess, undefined, true);
    expect(cols.find((c) => c.key === "ProcSeq")?.align).toBe("right");
    expect(cols.find((c) => c.key === "ProcName")?.align).toBe("left");
  });

  it("grids가 없는 config도 예외 없이 빈 배열", () => {
    expect(columnsFromConfig({})).toEqual([]);
    expect(columnsFromConfig(null)).toEqual([]);
  });
});

describe("resolveColumns", () => {
  const declared = [
    { key: "ProcName", caption: "공정명", align: "left" as const },
    { key: "Remark", caption: "비고", align: "left" as const },
    { key: "DeadCol", caption: "SP가 안 주는 컬럼", align: "left" as const },
  ];

  it("응답에 없는 선언 컬럼은 뺀다 (빈 열이 늘어서지 않게)", () => {
    const cols = resolveColumns({ columns: declared }, [
      { ProcName: "조립", Remark: null },
    ]);
    expect(cols.map((c) => c.key)).toEqual(["ProcName", "Remark"]);
  });

  it("★ 선언에 없던 응답 컬럼도 버리지 않고 뒤에 붙인다", () => {
    const cols = resolveColumns({ columns: declared }, [
      { ProcName: "조립", NewCol: 1 },
    ]);
    expect(cols.map((c) => c.key)).toEqual(["ProcName", "NewCol"]);
    expect(cols.find((c) => c.key === "NewCol")?.caption).toBe("NewCol");
  });

  it("선언이 아예 없으면 응답 키 전체를 쓴다 (동적 컬럼 SP 대비)", () => {
    const cols = resolveColumns({}, [{ A: 1, B: 2 }]);
    expect(cols.map((c) => c.key)).toEqual(["A", "B"]);
  });

  it("행마다 키가 달라도 합집합을 낸다", () => {
    const cols = resolveColumns({}, [{ A: 1 }, { B: 2 }]);
    expect(cols.map((c) => c.key).sort()).toEqual(["A", "B"]);
  });

  it("행이 없으면 빈 배열", () => {
    expect(resolveColumns({ columns: declared }, [])).toEqual([]);
  });
});
