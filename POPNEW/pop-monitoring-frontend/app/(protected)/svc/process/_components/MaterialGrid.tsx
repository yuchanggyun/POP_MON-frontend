"use client";
// app/(protected)/svc/process/_components/MaterialGrid.tsx
// 서비스처리(2000042) "투입자재" 탭(SS2, ControlSeq=53, 39컬럼) — P2. 편집 그리드(UI+상태만).
//
// 컬럼(운영 _TCAPgmSheets 실측 2026-08-06 READ-ONLY) 중 입력 컬럼을 재현:
//   품명(18001, 품번 연동)/단위(10007)/유무상(SMinor 1061)/통화(10005)/
//   비용구분(2000006=EVDM_SCACodeHelpCostType '8907|1' → lookup costtype)/
//   활동센터(50001)/창고(10006)/기타출고구분(UMinor 8025)/수량/단가/부가세포함여부/부가세율.
//   금액(CurAmt)·부가세(CurVat)·합계금액(TotalAmt)은 파생계산(calc.ts, ⚠잠정 규칙 — Lua 실측
//   확정은 P5) 읽기전용. 원화 환산(Dom*)·대리점 필드(*표기)는 P2 범위 밖.
import type { GridColumn, GridRowBase } from "../../reception/_components/ReceptionEditableGrid";
import ReceptionEditableGrid from "../../reception/_components/ReceptionEditableGrid";
import CodeHelpInput from "../../_components/lookup/CodeHelpInput";
import CodeCombo from "../../_components/lookup/CodeCombo";
import LookupCombo from "../../_components/lookup/LookupCombo";
import { computeMaterialAmounts } from "../_lib/calc";

export interface MaterialRow extends GridRowBase {
  /** 수정 로드된 기존 행의 ProcItemSeq(투입자재+부대비매출 통합 채번 공간). 신규 행은 없음. */
  rowSeq?: number;
  itemSeq: number;
  itemName: string;
  itemNo: string;
  unitSeq: number;
  unitName: string;
  chargeTypeSeq: number; // 유무상 (SMinor 1061)
  chargeTypeName: string;
  currSeq: number;
  currName: string;
  costTypeSeq: number; // 비용구분 (costtype lookup)
  costTypeName: string;
  cctrSeq: number;
  cctrName: string;
  whSeq: number;
  whName: string;
  umOutTypeSeq: number; // 기타출고구분 (UMinor 8025)
  umOutTypeName: string;
  qty: string;
  price: string;
  isInclusedVAT: boolean;
  vatRate: string; // 기본 10
  // 파생(읽기전용 표시)
  curAmt: string;
  curVat: string;
  totalAmt: string;
}

const COLUMNS: GridColumn<MaterialRow>[] = [
  { key: "itemName", label: "품명", width: 180 },
  { key: "itemNo", label: "품번", readOnly: true, width: 130 },
  { key: "unitName", label: "단위", width: 110 },
  { key: "chargeTypeName", label: "유무상", width: 120 },
  { key: "qty", label: "수량", type: "number", width: 90 },
  { key: "price", label: "단가", type: "number", width: 110 },
  { key: "currName", label: "통화", width: 110 },
  { key: "isInclusedVAT", label: "부가세포함", width: 90 },
  { key: "vatRate", label: "부가세율(%)", type: "number", width: 90 },
  { key: "curAmt", label: "금액", readOnly: true, width: 110 },
  { key: "curVat", label: "부가세", readOnly: true, width: 100 },
  { key: "totalAmt", label: "합계금액", readOnly: true, width: 110 },
  { key: "costTypeName", label: "비용구분", width: 130 },
  { key: "cctrName", label: "활동센터", width: 150 },
  { key: "whName", label: "창고", width: 150 },
  { key: "umOutTypeName", label: "기타출고구분", width: 140 },
];

function emptyRow(): Omit<MaterialRow, "_rid"> {
  return {
    itemSeq: 0,
    itemName: "",
    itemNo: "",
    unitSeq: 0,
    unitName: "",
    chargeTypeSeq: 0,
    chargeTypeName: "",
    currSeq: 0,
    currName: "",
    costTypeSeq: 0,
    costTypeName: "",
    cctrSeq: 0,
    cctrName: "",
    whSeq: 0,
    whName: "",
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

/** 수량/단가/부가세 설정이 바뀔 때 파생 3필드를 함께 갱신한 patch 를 만든다(불변). */
function withAmounts(row: MaterialRow, patch: Partial<MaterialRow>): Partial<MaterialRow> {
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
  rows: MaterialRow[];
  onChange: (rows: MaterialRow[]) => void;
}

export default function MaterialGrid({ rows, onChange }: Props) {
  const patchRow = (rid: string, patch: Partial<MaterialRow>) =>
    onChange(rows.map((r) => (r._rid === rid ? { ...r, ...patch } : r)));

  return (
    <div>
      <p className="mb-2 text-[11px] text-[#7c8b9c]">
        투입자재(SS2). 금액·부가세·합계는 자동계산(잠정 규칙 — P5 전 원화면 Lua 실측 확정),
        저장은 P5에서 연결됩니다.
      </p>
      <ReceptionEditableGrid
        columns={COLUMNS}
        rows={rows}
        onChange={onChange}
        makeEmptyRow={emptyRow}
        ariaLabel="투입자재"
        renderCell={(row, col) => {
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
                    // 품목의 기본 단위 연동(item lookup extra 실측: unitSeq/unitName)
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
          if (col.key === "costTypeName") {
            return (
              <LookupCombo
                code="costtype"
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
          if (col.key === "whName") {
            return (
              <CodeHelpInput
                code="wh"
                valueSeq={row.whSeq}
                valueName={row.whName}
                onPick={(seq, name) => patchRow(row._rid, { whSeq: seq, whName: name })}
                placeholder="창고"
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
