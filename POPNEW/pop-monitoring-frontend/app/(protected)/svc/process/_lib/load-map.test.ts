// 서비스처리 수정 로드 매핑 유닛 — 원 계약 함정(라벨 역전·nchar 플래그·패딩·3키 패스스루·
// 통합 채번·D 재구성)을 고정한다.
import { describe, expect, it } from "vitest";
import {
  expenseRowsFromLoad,
  formFromProcessMaster,
  isoDate,
  isoTime,
  makeSeqAllocator,
  materialRowsFromLoad,
  passthroughFromMaster,
  qcRowsFromLoad,
  tagRowsForUpdate,
  vatFlag,
  workRowsFromLoad,
} from "./load-map";

describe("변환 헬퍼", () => {
  it("isoDate: YYYYMMDD→ISO, nchar 패딩·빈값·1900 센티널은 공란", () => {
    expect(isoDate("20260825")).toBe("2026-08-25");
    expect(isoDate("        ")).toBe("");
    expect(isoDate("")).toBe("");
    expect(isoDate(null)).toBe("");
    expect(isoDate("19000101")).toBe("");
  });

  it("isoTime: HHMM→HH:MM", () => {
    expect(isoTime("0930")).toBe("09:30");
    expect(isoTime("")).toBe("");
  });

  it("vatFlag: IsInclusedVAT 는 nchar(1) '0'/'1' 문자열(실측) — 숫자 1도 관용", () => {
    expect(vatFlag("1")).toBe(true);
    expect(vatFlag("1 ")).toBe(true); // nchar 패딩
    expect(vatFlag("0")).toBe(false);
    expect(vatFlag(1)).toBe(true);
    expect(vatFlag(null)).toBe(false);
  });
});

const masterRow = {
  ProcSeq: 38051,
  ProcNo: "AS202608070001",
  CustSeq: 127933,
  RecvSeq: 46584,
  ProcState: 8905001,
  ProcDate: "20260807",
  ProcTitme: "0900",
  ProcDeptSeq: 885,
  ProcEmpSeq: 140,
  PJTSeq: 0,
  ItemSeq: 1032226,
  SerialNo: "0017",
  ASHClass: 10010001,
  ASMClass: 89017001,
  ASLClass: 89018001,
  ErrHClass: 10013001,
  ErrMClass: 10014001,
  ErrLClass: 10015001,
  Remark: "기존 비고  ", // 패스스루는 원문 그대로(트림 금지)
  ASState: "현상",
  ASCause: "원인",
  ASMeasure: "대책",
  ASWorkList: "작업내용",
  LotNo: "HX300L",
  ProcPhoto: "photo/a.jpg",
  FileSeq: 4321,
  RepairTime: 2.5,
  InvoiceNoCom: "INV-1              ", // nchar(20) 패딩 — 폼 값은 trimEnd
  PartsShipDate: "        ",
  ASProcCd: 2000023001,
  CustName: "거래처",
  ProcDeptName: "부서",
  ProcEmpName: "사원",
  PJTName: "",
  ItemName: "품명",
  ItemNo: "품번",
  Spec: "규격",
  RecvNo: "AS202607280001",
  RecvName: "접수명",
  RecvDate: "20260728",
  RecvTime: "1030",
  ReqDate: "20260727",
  ReqTime: "0900",
  ReqName: "요청자",
  ReqCall: "010",
  ASCheck: "점검내용",
  CfmCode: "미상신",
};

describe("formFromProcessMaster / passthroughFromMaster", () => {
  it("저장 계약 필드 복원(SEQ+NAME 쌍·일자/시간 변환·nchar 트림)", () => {
    const f = formFromProcessMaster(masterRow);
    expect(f.procSeq).toBe(38051);
    expect(f.procNo).toBe("AS202608070001");
    expect(f.recvSeq).toBe("46584"); // 폼은 문자열 입력
    expect(f.cust).toEqual({ seq: 127933, name: "거래처" });
    expect(f.procDate).toBe("2026-08-07");
    expect(f.procTitme).toBe("09:00");
    expect(f.partsShipDate).toBe(""); // nchar(8) 공백 패딩 → 공란
    expect(f.invoiceNoCom).toBe("INV-1"); // nchar(20) 패딩 제거
    expect(f.repairTime).toBe("2.5");
    expect(f.asProc.seq).toBe(2000023001); // 유무상은 EVDM_TSIASCustProc.ASProcCd(확장 헤더)
    expect(f.asState).toBe("현상");
    expect(f.asCheck).toBe("점검내용"); // 접수 확장 표시(처리 저장 계약엔 없음)
    expect(f.cfmCode).toBe("미상신");
    expect(f.owner).toBe(""); // 원 조회 SP 미반환 — 원화면 동일 공란
  });

  it("패스스루(remark/procPhoto/fileSeq)는 원문 그대로 — U 재저장 시 소실/변조 방지", () => {
    const p = passthroughFromMaster(masterRow);
    expect(p.remark).toBe("기존 비고  "); // 트림 금지
    expect(p.procPhoto).toBe("photo/a.jpg");
    expect(p.fileSeq).toBe(4321);
  });
});

const itemRow = {
  ProcSeq: 38051,
  ProcItemSeq: 3,
  CostType: 8907001,
  ItemSeq: 11,
  UnitSeq: 2,
  Qty: "1.00000",
  ChargeType: 1061001,
  CurrSeq: 1,
  Price: "1000.00000",
  CurAmt: "1000.00000",
  CurVat: "100.00000",
  TotalAmt: "1100.00000",
  UMOutType: 8025001,
  IsInclusedVAT: "1",
  CostTypeName: "부품비",
  UnitName: "EA",
  ChargeTypeName: "유상",
  CurrName: "KRW",
  UMOutTypeName: "기타출고",
  ItemName: "품명",
  ItemNo: "품번",
  CCtrSeq: 7,
  CCtrName: "센터",
  VATRate: 10,
  CustSeq: 0,
  CustName: "",
};

describe("그리드 로드 매핑", () => {
  it("투입자재/부대비: rowSeq=ProcItemSeq, decimal→간결 문자열, IsInclusedVAT nchar 판정", () => {
    const [m] = materialRowsFromLoad([itemRow]);
    expect(m.rowSeq).toBe(3);
    expect(m.qty).toBe("1");
    expect(m.totalAmt).toBe("1100");
    expect(m.isInclusedVAT).toBe(true);
    expect(m.costTypeSeq).toBe(8907001);
    expect(m.whSeq).toBe(0); // 조회 SP 미반환·저장 계약에도 없음

    const [b] = expenseRowsFromLoad([{ ...itemRow, CustSeq: 999, CustName: "매입처" }], "purchase");
    expect(b.custSeq).toBe(999);
    const [s] = expenseRowsFromLoad([itemRow], "sales");
    expect(s.custSeq).toBe(0);
  });

  it("작업시간: ★라벨↔필드 역전 — WorkDateTo(원컬럼)=작업시작일 → workStartDate", () => {
    const [w] = workRowsFromLoad([
      {
        ProcSeq: 38051,
        ProcWorkSeq: 2,
        WorkEmpSeq: 140,
        WorkDateTo: "20260807", // 작업시작일(라벨)
        WorkDateFr: "20260808", // 작업종료일(라벨)
        WorkTimeTo: "0900",
        WorkTimeFr: "1800",
        ManWork: 1,
        ManWorkUnit: 10016001,
        Remark: "비고",
        WorkEmpName: "작업자",
        ManWorkUnitName: "시간",
        ItemSeq: 164103,
        ItemNo: "W-1",
        ItemName: "작업명",
      },
    ]);
    expect(w.rowSeq).toBe(2);
    expect(w.workStartDate).toBe("2026-08-07");
    expect(w.workEndDate).toBe("2026-08-08");
    expect(w.workStartTime).toBe("09:00");
    expect(w.workItemSeq).toBe(164103);
  });

  it("품질관리: ProcQcSeq 비-NULL 행만 + ★procItemSeq 패스스루(U/D 3키 조인)", () => {
    const qcBase = {
      ItemSeq: 11,
      ItemName: "품명",
      ItemNo: "품번",
      ProcSeq: 38051,
      WergAmt: null,
      LossCost: "5000.00000",
      QCCustSeq: 777,
      ClaimType: "유형",
      ClaimContents: "내용",
      CauseType: "원인유형",
      Cause: "비고",
      QCCustName: "원인처",
      IsFinName: "접수",
      CauseDeptName: "부서",
      CauseDeptSeq: 885,
      ExpectedLossAmt: "1100.00000",
    };
    const rows = qcRowsFromLoad([
      { ...qcBase, ProcItemSeq: 3, ProcQcSeq: 1, IsFin: 1070001 },
      { ...qcBase, ProcItemSeq: 4, ProcQcSeq: null, IsFin: null }, // QC 미등록 품목행 — 제외
    ]);
    expect(rows).toHaveLength(1);
    expect(rows[0].rowSeq).toBe(1);
    expect(rows[0].procItemSeq).toBe(3);
    expect(rows[0].qcItemSeq).toBe(11);
    expect(rows[0].wergAmt).toBe("");
    expect(rows[0].lossCost).toBe("5000");
    expect(rows[0].expectedLossAmt).toBe("1100"); // 파생 표시(원화면 동일)
  });
});

describe("U 저장 행 태깅", () => {
  it("기존=U / 신규=A(할당) / 스냅샷에만 있으면=D(스냅샷 데이터 재구성)", () => {
    type R = { rowSeq?: number; v: string };
    const original: (R & { rowSeq: number })[] = [
      { rowSeq: 1, v: "one" },
      { rowSeq: 2, v: "two" },
    ];
    const current: R[] = [
      { rowSeq: 1, v: "one-edited" },
      { v: "new" }, // 신규
    ];
    const alloc = makeSeqAllocator(original.map((r) => r.rowSeq));
    const tagged = tagRowsForUpdate(current, original, alloc);
    expect(tagged).toEqual([
      { rowSeq: 1, v: "one-edited", workingTag: "U" },
      { rowSeq: 3, v: "new", workingTag: "A" },
      { rowSeq: 2, v: "two", workingTag: "D" }, // 삭제된 행 — 스냅샷 데이터로 D
    ]);
  });

  it("★투입자재+부대비매출 통합 채번 — 공유 할당기로 PK(ProcItemSeq) 충돌 방지", () => {
    const origMat = [{ rowSeq: 1, v: "m1" }];
    const origExp = [{ rowSeq: 2, v: "e1" }];
    const alloc = makeSeqAllocator([...origMat, ...origExp].map((r) => r.rowSeq));
    const mat = tagRowsForUpdate([{ v: "m-new" }], origMat, alloc);
    const exp = tagRowsForUpdate([{ v: "e-new" }], origExp, alloc);
    // 신규 행 키가 두 그리드에 걸쳐 3,4 로 유일해야 한다
    const newSeqs = [...mat, ...exp].filter((r) => r.workingTag === "A").map((r) => r.rowSeq);
    expect(newSeqs.sort()).toEqual([3, 4]);
  });
});
