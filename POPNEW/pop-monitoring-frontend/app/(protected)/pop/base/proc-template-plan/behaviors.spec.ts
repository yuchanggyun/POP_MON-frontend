import { describe, it, expect } from "vitest";
import {
  MAN_HOUR_PER_WORKER,
  rowKeyOf,
  withRowKey,
  isGroupHeader,
  isLockedRow,
  indentLevel,
  formatManHour,
  applyCellChange,
  buildSavePayload,
  newRowDefaults,
  extractSaveError,
  parseTemplateSeqParam,
} from "./behaviors";

const lk = {
  templates: [{ seq: 36, name: "사다리_25_53C" }],
  procLocs: [
    { seq: 28, name: "FE_사다리 사다리제관" },
    { seq: 13, name: "FE_사다리 사다리조립" },
  ],
};

// 운영 /schedule?templateSeq=36 실응답 형상(2026-09-03 READ-ONLY GET) 축약 픽스처
const header = {
  TemplateSeq: 36, TemplatProcNo: "1", ProcTypeSeq: 0, ProcTypeProcNo: "001", ProcSeq: 0,
  ProcName: "  FE_사다리 사다리제관_53C", StdWorkTime: 0, ProcLocSeq: 0, ProcLocName: "",
  WorkStrDay: null, WorkStrTime: null, WorkEndDay: null, WorkEndTime: null, WorkerQty: null, AllManHour: null,
};
const proc = {
  TemplateSeq: 36, TemplatProcNo: "1", ProcTypeSeq: 256, ProcTypeProcNo: "7", ProcSeq: 362,
  ProcName: "    FE_제관_1단-[준비] 파이프 절단작업", StdWorkTime: 6, ProcLocSeq: 28,
  ProcLocName: "FE_사다리 사다리제관", WorkStrDay: "1", WorkStrTime: "08:30", WorkEndDay: "1",
  WorkEndTime: "15:30", WorkerQty: 1, AllManHour: 8.5,
};

describe("화면6 behaviors", () => {
  it("MAN_HOUR_PER_WORKER는 서버 상수 8.5", () => {
    expect(MAN_HOUR_PER_WORKER).toBe(8.5);
  });

  it("rowKeyOf/withRowKey: PK 5필드 합성키(PoPProcSeq 고정 0 우회)", () => {
    expect(rowKeyOf(proc)).toBe("36_1_256_7_362");
    expect(rowKeyOf(header)).toBe("36_1_0_001_0");
    const out = withRowKey([header, proc]);
    expect(out[0]._rowKey).toBe("36_1_0_001_0");
    expect(out[1]._rowKey).toBe("36_1_256_7_362");
    expect(out[1]).not.toBe(proc); // 불변: 원본 객체 미변경
    expect((proc as Record<string, unknown>)._rowKey).toBeUndefined();
  });

  it("isGroupHeader: ProcTypeSeq 0 / '0' / null / undefined → true, 256 → false", () => {
    expect(isGroupHeader(header)).toBe(true);
    expect(isGroupHeader({ ProcTypeSeq: "0" })).toBe(true);
    expect(isGroupHeader({ ProcTypeSeq: null })).toBe(true);
    expect(isGroupHeader({})).toBe(true);
    expect(isGroupHeader(proc)).toBe(false);
  });

  it("isLockedRow: 조회된 그룹행은 잠금, 신규(A) 빈행은 ProcTypeSeq=0이어도 편집 가능", () => {
    expect(isLockedRow({ state: "", data: header })).toBe(true);
    expect(isLockedRow({ state: "U", data: header })).toBe(true);
    expect(isLockedRow({ state: "A", data: newRowDefaults(36) })).toBe(false);
    expect(isLockedRow({ state: "", data: proc })).toBe(false);
  });

  it("indentLevel: 선행공백 2칸=1, 4칸=2, 없음=0, 비문자열=0", () => {
    expect(indentLevel(header.ProcName)).toBe(1);
    expect(indentLevel(proc.ProcName)).toBe(2);
    expect(indentLevel("FE_루트")).toBe(0);
    expect(indentLevel(null)).toBe(0);
    expect(indentLevel(" 홀수공백")).toBe(0); // 2칸 단위 내림
  });

  it("formatManHour: 정수는 그대로, 소수는 1자리, 빈값은 빈문자열", () => {
    expect(formatManHour(8.5)).toBe("8.5");
    expect(formatManHour(17)).toBe("17");
    expect(formatManHour(0)).toBe("0");
    expect(formatManHour(null)).toBe("");
    expect(formatManHour("")).toBe("");
    expect(formatManHour("abc")).toBe("abc");
  });

  it("applyCellChange(ProcLocName): seq → ProcLocSeq+ProcLocName 동반 갱신, 0 → 해제, 미존재 → 해제", () => {
    expect(applyCellChange(proc, "ProcLocName", 13, lk)).toMatchObject({ ProcLocSeq: 13, ProcLocName: "FE_사다리 사다리조립" });
    expect(applyCellChange(proc, "ProcLocName", 0, lk)).toMatchObject({ ProcLocSeq: 0, ProcLocName: "" });
    expect(applyCellChange(proc, "ProcLocName", 9999, lk)).toMatchObject({ ProcLocSeq: 0, ProcLocName: "" });
  });

  it("applyCellChange(WorkerQty): 원값 보존 + AllManHour = qty×8.5 파생", () => {
    const r = applyCellChange(proc, "WorkerQty", "2", lk);
    expect(r.WorkerQty).toBe("2");
    expect(r.AllManHour).toBe(17);
    expect(applyCellChange(proc, "WorkerQty", "", lk).AllManHour).toBe(0);
    expect(applyCellChange(proc, "WorkerQty", "abc", lk).AllManHour).toBe(0);
    expect(r).not.toBe(proc);
  });

  it("applyCellChange(기타 필드): 그대로 기록", () => {
    expect(applyCellChange(proc, "WorkStrTime", "09:00", lk).WorkStrTime).toBe("09:00");
    expect(applyCellChange(proc, "WorkEndDay", "3", lk).WorkEndDay).toBe("3");
  });

  it("buildSavePayload: ProcTypeSeq<=0 제외, 11필드 형변환(null→'' / 숫자)", () => {
    const rows = [
      { data: header },
      { data: { ...proc, WorkerQty: "2", WorkStrDay: null } },
      { data: newRowDefaults(36) },
    ];
    const out = buildSavePayload(rows);
    expect(out).toHaveLength(1);
    expect(out[0]).toEqual({
      TemplateSeq: 36, TemplatProcNo: "1", ProcTypeSeq: 256, ProcTypeProcNo: "7", ProcSeq: 362,
      ProcLocSeq: 28, WorkStrDay: "", WorkStrTime: "08:30", WorkEndDay: "1", WorkEndTime: "15:30", WorkerQty: 2,
    });
    expect(Object.keys(out[0])).toHaveLength(11);
  });

  it("newRowDefaults: 현재 템플릿 고정, 키 0, 편집필드 빈값", () => {
    const d = newRowDefaults(36);
    expect(d).toMatchObject({ TemplateSeq: 36, ProcTypeSeq: 0, ProcSeq: 0, TemplatProcNo: "", ProcTypeProcNo: "", ProcLocSeq: 0, WorkerQty: 0, AllManHour: 0 });
    expect(d.WorkStrDay).toBe("");
  });

  it("extractSaveError: Status≠0 행의 Result/Message, 없으면 기본 문구", () => {
    expect(extractSaveError({ rows: [{ Status: 0 }, { Status: 1, Result: "키 중복" }] })).toBe("키 중복");
    expect(extractSaveError({ rows: [{ Status: 2, Message: "거부" }] })).toBe("거부");
    expect(extractSaveError({ rows: [] })).toBe("저장 거부(원인 불명)");
    expect(extractSaveError(null)).toBe("저장 거부(원인 불명)");
  });

  it("parseTemplateSeqParam: 양의 정수만, 그 외 0", () => {
    expect(parseTemplateSeqParam("36")).toBe(36);
    expect(parseTemplateSeqParam("0")).toBe(0);
    expect(parseTemplateSeqParam("-3")).toBe(0);
    expect(parseTemplateSeqParam("3.5")).toBe(0);
    expect(parseTemplateSeqParam("abc")).toBe(0);
    expect(parseTemplateSeqParam(null)).toBe(0);
  });
});
