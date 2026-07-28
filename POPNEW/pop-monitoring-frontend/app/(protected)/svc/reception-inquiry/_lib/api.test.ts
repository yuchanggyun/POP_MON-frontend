// app/(protected)/svc/reception-inquiry/_lib/api.test.ts
// 근본원인: useDay/smExpKind/dvPlaceSeq 등 z.number() 필드가 실데이터에서 null인 행을 만나면
// receptionInquiryRowSchema.parse()가 throw → "조회 실패"(fetch는 200이나 렌더 실패).
// svcw-query-fix-brief.md FIX1 — null 허용(.nullable().catch(null))으로 복원력화되었는지 검증.

import { describe, it, expect } from "vitest";
import { receptionInquiryRowSchema } from "./api";

/** 라이브 표본(db206)에서 전부 non-null인 유효 행 1건 (스키마 필드 전체 커버) */
const VALID_ROW = {
  recvSeq: 1,
  recvNo: "R2026001",
  asHClass: 1,
  asMClass: 1,
  asLClass: 1,
  recvDate: "2026-07-01",
  recvTime: "09:00",
  recvDeptSeq: 1,
  recvEmpSeq: 1,
  reqDate: "2026-07-01",
  reqTime: "09:00",
  reqName: "홍길동",
  reqCall: "010-0000-0000",
  deptSeq: 1,
  empSeq: 1,
  chargeType: 1,
  pjtSeq: 1,
  itemSeq: 1,
  serialNo: "SN001",
  remark: "",
  asState: "",
  custSeq: 1,
  dvPlaceSeq: 1,
  owner: "",
  custName: "거래처A",
  asHClassName: "",
  asMClassName: "",
  asLClassName: "",
  recvDeptName: "",
  recvEmpName: "",
  deptName: "",
  empName: "",
  pjtName: "",
  bizUnitName: "",
  itemName: "",
  itemNo: "",
  spec: "",
  lotNo: "",
  suffName: "",
  recvName: "",
  delvCondition: "",
  finishExpDate: "",
  address: "",
  bizUnit: 1,
  workProcAreaCd: 1,
  toolSeq: 1,
  toolNo: "",
  fileSeq: 1,
  asProcCd: 1,
  umGuarantTypeName: "",
  delvConditionCd: "",
  delvConditionName: "",
  umGuarantType: 1,
  dvPlaceName: "",
  dvPlaceEmpName: "",
  dvPlaceAddr: "",
  asProcName: "",
  smExpKind: 1,
  smExpKindName: "",
  procSeq: 1,
  reqSeq: 1,
  inOutDate: "",
  assureDateTo: "",
  assureDateFr: "",
  procNo: "",
  useDay: 5,
  asCheck: "",
  failDate: "",
  claimedDate: "",
  useTime: "",
  approvalStatus: "",
};

describe("receptionInquiryRowSchema", () => {
  it("전부 non-null인 유효 행은 parse 통과", () => {
    expect(() => receptionInquiryRowSchema.parse(VALID_ROW)).not.toThrow();
  });

  it("useDay/smExpKind/dvPlaceSeq가 null인 실측 행도 throw 없이 parse (근본원인 재현)", () => {
    const rowWithNulls = {
      ...VALID_ROW,
      useDay: null,
      smExpKind: null,
      dvPlaceSeq: null,
    };
    const parsed = receptionInquiryRowSchema.parse(rowWithNulls);
    expect(parsed.useDay).toBeNull();
    expect(parsed.smExpKind).toBeNull();
    expect(parsed.dvPlaceSeq).toBeNull();
  });

  it("나머지 number 필드도 null이면 throw 없이 null로 통과(.catch(null))", () => {
    const rowAllNumbersNull = {
      ...VALID_ROW,
      asHClass: null,
      recvDeptSeq: null,
      custSeq: null,
      bizUnit: null,
      procSeq: null,
    };
    expect(() => receptionInquiryRowSchema.parse(rowAllNumbersNull)).not.toThrow();
  });
});
