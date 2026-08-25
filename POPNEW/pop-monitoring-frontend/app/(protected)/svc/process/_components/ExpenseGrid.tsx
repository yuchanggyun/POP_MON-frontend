"use client";
// app/(protected)/svc/process/_components/ExpenseGrid.tsx
// 서비스처리(2000042) "부대비매출"(SS3, ControlSeq=80) / "부대비매입"(SS6, ControlSeq=173) — P3.
// 두 시트는 컬럼 구성이 동일하고(운영 _TCAPgmSheets 실측 2026-08-06 READ-ONLY) 매입만
// 거래처(17001) 컬럼이 추가라 variant 하나로 재현한다. 편집 UI+상태만(저장 P5).
//
// ⚠ 비용구분은 투입자재(SS2)와 다른 부분집합이다 — CodeHelpParams '8907|0'(추가항목
//   ValueText='0', 부대비용군) 실측. LookupCombo params 로 오버라이드한다.
//   금액·부가세·합계 파생계산은 SS2 와 동일한 잠정 규칙(calc.ts — P5 전 Lua 실측 확정).
import type { GridColumn, GridRowBase } from "../../reception/_components/ReceptionEditableGrid";
import ReceptionEditableGrid from "../../reception/_components/ReceptionEditableGrid";
import CodeHelpInput from "../../_components/lookup/CodeHelpInput";
import CodeCombo from "../../_components/lookup/CodeCombo";
import LookupCombo from "../../_components/lookup/LookupCombo";
import { computeMaterialAmounts } from "../_lib/calc";

export interface ExpenseRow extends GridRowBase {
  /** 수정 로드된 기존 행 키 — 매출(SS3)은 ProcItemSeq(투입자재와 통합 공간), 매입(SS6)은 자체 ProcItemSeq. */
  rowSeq?: number;
  custSeq: number; // 매입(SS6) 전용 — 매출(SS3)에서는 미표시
  custName: string;
  costTypeSeq: number;
  costTypeName: string;
  cctrSeq: number;
  cctrName: string;
  itemSeq: number;
  itemName: string;
  itemNo: string;
  unitSeq: number;
  unitName: string;
  chargeTypeSeq: number;
  chargeTypeName: string;
  currSeq: number;
  currName: string;
  umOutTypeSeq: number;
  umOutTypeName: string;
  qty: string;
  price: string;
  isInclusedVAT: boolean;
  vatRate: string;
  curAmt: string;
  curVat: string;
  totalAmt: string;
}

const BASE_COLUMNS: GridColumn<ExpenseRow>[] = [
  { key: "costTypeName", label: "비용구분", width: 130 },
  { key: "cctrName", label: "활동센터", width: 150 },
  { key: "itemName", label: "품명", width: 180 },
  { key: "itemNo", label: "품번", readOnly: true, width: 130 },
  { key: "unitName", label: "단위", width: 110 },
  { key: "qty", label: "수량", type: "number", width: 90 },
  { key: "chargeTypeName", label: "유무상", width: 120 },
  { key: "currName", label: "통화", width: 110 },
  { key: "isInclusedVAT", label: "부가세포함", width: 90 },
  { key: "price", label: "단가", type: "number", width: 110 },
  { key: "vatRate", label: "부가세율(%)", type: "number", width: 90 },
  { key: "curAmt", label: "금액", readOnly: true, width: 110 },
  { key: "curVat", label: "부가세", readOnly: true, width: 100 },
  { key: "totalAmt", label: "합계금액", readOnly: true, width: 110 },
  { key: "umOutTypeName", label: "기타출고구분", width: 140 },
];

function emptyRow(): Omit<ExpenseRow, "_rid"> {
  return {
    custSeq: 0,
    custName: "",
    costTypeSeq: 0,
    costTypeName: "",
    cctrSeq: 0,
    cctrName: "",
    itemSeq: 0,
    itemName: "",
    itemNo: "",
    unitSeq: 0,
    unitName: "",
    chargeTypeSeq: 0,
    chargeTypeName: "",
    currSeq: 0,
    currName: "",
    umOutTypeSeq: 0,
    umOutTypeName: "",
    qty: "",
    price: "",
    isInclusedVAT: false,
    vatRate: "10",
    curAmt: "",
    curVat: "",
    totalAmt: "",
  };
}

function withAmounts(row: ExpenseRow, patch: Partial<ExpenseRow>): Partial<ExpenseRow> {
  const next = { ...row, ...patch };
  const a = computeMaterialAmounts(
    Number(next.qty),
    Number(next.price),
    next.isInclusedVAT,
    Number(next.vatRate),
  );
  return {
    ...patch,
    curAmt: next.qty === "" && next.price === "" ? "" : String(a.curAmt),
    curVat: next.qty === "" && next.price === "" ? "" : String(a.curVat),
    totalAmt: next.qty === "" && next.price === "" ? "" : String(a.totalAmt),
  };
}

interface Props {
  variant: "sales" | "purchase"; // sales=부대비매출(SS3) / purchase=부대비매입(SS6, 거래처 추가)
  rows: ExpenseRow[];
  onChange: (rows: ExpenseRow[]) => void;
}

export default function ExpenseGrid({ variant, rows, onChange }: Props) {
  const columns: GridColumn<ExpenseRow>[] =
    variant === "purchase"
      ? [{ key: "custName", label: "거래처", width: 170 }, ...BASE_COLUMNS]
      : BASE_COLUMNS;

  const patchRow = (rid: string, patch: Partial<ExpenseRow>) =>
    onChange(rows.map((r) => (r._rid === rid ? { ...r, ...patch } : r)));

  return (
    <div>
      <p className="mb-2 text-[11px] text-[#7c8b9c]">
        {variant === "sales" ? "부대비매출(SS3)" : "부대비매입(SS6)"}. 금액·부가세·합계는
        자동계산(잠정 규칙), 저장은 P5에서 연결됩니다.
      </p>
      <ReceptionEditableGrid
        columns={columns}
        rows={rows}
        onChange={onChange}
        makeEmptyRow={emptyRow}
        ariaLabel={variant === "sales" ? "부대비매출" : "부대비매입"}
        renderCell={(row, col) => {
          if (col.key === "custName") {
            return (
              <CodeHelpInput
                code="cust"
                valueSeq={row.custSeq}
                valueName={row.custName}
                onPick={(seq, name) => patchRow(row._rid, { custSeq: seq, custName: name })}
                placeholder="거래처"
              />
            );
          }
          if (col.key === "costTypeName") {
            return (
              <LookupCombo
                code="costtype"
                // 부대비 시트는 추가항목 ValueText='0' 부분집합(원화면 '8907|0' 실측)
                params={{ param1: "8907", param2: "0" }}
                valueSeq={row.costTypeSeq}
                onChange={(seq, name) =>
                  patchRow(row._rid, { costTypeSeq: seq, costTypeName: name })
                }
                width={120}
              />
            );
          }
          if (col.key === "cctrName") {
            return (
              <CodeHelpInput
                code="cctr"
                valueSeq={row.cctrSeq}
                valueName={row.cctrName}
                onPick={(seq, name) => patchRow(row._rid, { cctrSeq: seq, cctrName: name })}
                placeholder="활동센터"
              />
            );
          }
          if (col.key === "itemName") {
            return (
              <CodeHelpInput
                code="item"
                valueSeq={row.itemSeq}
                valueName={row.itemName}
                onPick={(seq, name, extra) =>
                  patchRow(row._rid, {
                    itemSeq: seq,
                    itemName: name,
                    itemNo: extra && extra.itemNo != null ? String(extra.itemNo) : "",
                    unitSeq:
                      extra && typeof extra.unitSeq === "number" ? extra.unitSeq : row.unitSeq,
                    unitName:
                      extra && extra.unitName != null ? String(extra.unitName) : row.unitName,
                  })
                }
                placeholder="품명"
              />
            );
          }
          if (col.key === "unitName") {
            return (
              <CodeHelpInput
                code="unit"
                valueSeq={row.unitSeq}
                valueName={row.unitName}
                onPick={(seq, name) => patchRow(row._rid, { unitSeq: seq, unitName: name })}
                placeholder="단위"
              />
            );
          }
          if (col.key === "chargeTypeName") {
            return (
              <CodeCombo
                table="S"
                major={1061}
                valueSeq={row.chargeTypeSeq}
                onChange={(seq, name) =>
                  patchRow(row._rid, { chargeTypeSeq: seq, chargeTypeName: name })
                }
                width={110}
              />
            );
          }
          if (col.key === "currName") {
            return (
              <CodeHelpInput
                code="curr"
                valueSeq={row.currSeq}
                valueName={row.currName}
                onPick={(seq, name) => patchRow(row._rid, { currSeq: seq, currName: name })}
                placeholder="통화"
              />
            );
          }
          if (col.key === "umOutTypeName") {
            return (
              <CodeCombo
                table="U"
                major={8025}
                valueSeq={row.umOutTypeSeq}
                onChange={(seq, name) =>
                  patchRow(row._rid, { umOutTypeSeq: seq, umOutTypeName: name })
                }
                width={130}
              />
            );
          }
          if (col.key === "isInclusedVAT") {
            return (
              <span className="flex h-[28px] items-center justify-center">
                <input
                  type="checkbox"
                  aria-label="부가세포함여부"
                  checked={row.isInclusedVAT}
                  onChange={(e) =>
                    patchRow(row._rid, withAmounts(row, { isInclusedVAT: e.target.checked }))
                  }
                />
              </span>
            );
          }
          if (col.key === "qty" || col.key === "price" || col.key === "vatRate") {
            return (
              <input
                type="number"
                className="h-[28px] w-full min-w-[64px] rounded-[3px] border border-[#c3cedb] bg-white px-1.5 text-right text-[12px] text-[#1c2b3a] outline-none focus:border-[#1e5fb4] focus:ring-2 focus:ring-[#1e5fb4]/15"
                value={String(row[col.key] ?? "")}
                onChange={(e) =>
                  patchRow(row._rid, withAmounts(row, { [col.key]: e.target.value }))
                }
              />
            );
          }
          return undefined;
        }}
      />
    </div>
  );
}
