"use client";
// app/(protected)/svc/process/_components/QcGrid.tsx
// 서비스처리(2000042) "품질관리" 탭(SS7, ControlSeq=256) — P3. 편집 UI+상태만(저장 P5).
// 컬럼(운영 실측 2026-08-06 READ-ONLY): 고품접수여부(SMinor 1070 콤보)/원인처(2000016=
// EVDM_SCACodeHelpCust → lookup qccust)/Claim보상금액/실손실비용/예상손실비용/불량유형/
// 불량내용/원인유형/원인부서(10010)/비고.
import type { GridColumn, GridRowBase } from "../../reception/_components/ReceptionEditableGrid";
import ReceptionEditableGrid from "../../reception/_components/ReceptionEditableGrid";
import CodeHelpInput from "../../_components/lookup/CodeHelpInput";
import CodeCombo from "../../_components/lookup/CodeCombo";

export interface QcRow extends GridRowBase {
  /** 수정 로드된 기존 행의 ProcQcSeq. 신규 행은 없음. */
  rowSeq?: number;
  /** ★U/D 필수 패스스루 — QcSave 의 U/D 는 ProcSeq+ProcQcSeq+ProcItemSeq 3키 조인(실측).
   * 누락 시 조용한 no-op. 운영 1,801/1,801행 전부 보유. 웹 신규 행은 없음(문서화된 한계). */
  procItemSeq?: number;
  /** 로드된 품목행 ItemSeq(표시·저장 패스스루) */
  qcItemSeq?: number;
  isFinSeq: number; // 고품접수여부 (SMinor 1070)
  isFinName: string;
  qcCustSeq: number; // 원인처
  qcCustName: string;
  wergAmt: string; // Claim보상금액
  lossCost: string; // 실손실비용
  expectedLossAmt: string; // 예상손실비용
  claimType: string; // 불량유형
  claimContents: string; // 불량내용
  causeType: string; // 원인유형
  causeDeptSeq: number; // 원인부서
  causeDeptName: string;
  cause: string; // 비고
}

const COLUMNS: GridColumn<QcRow>[] = [
  { key: "isFinName", label: "고품접수여부", width: 130 },
  { key: "qcCustName", label: "원인처", width: 170 },
  { key: "wergAmt", label: "Claim보상금액", type: "number", width: 120 },
  { key: "lossCost", label: "실손실비용", type: "number", width: 110 },
  { key: "expectedLossAmt", label: "예상손실비용", type: "number", width: 110 },
  { key: "claimType", label: "불량유형", width: 130 },
  { key: "claimContents", label: "불량내용", width: 200 },
  { key: "causeType", label: "원인유형", width: 130 },
  { key: "causeDeptName", label: "원인부서", width: 150 },
  { key: "cause", label: "비고", width: 200 },
];

function emptyRow(): Omit<QcRow, "_rid"> {
  return {
    isFinSeq: 0,
    isFinName: "",
    qcCustSeq: 0,
    qcCustName: "",
    wergAmt: "",
    lossCost: "",
    expectedLossAmt: "",
    claimType: "",
    claimContents: "",
    causeType: "",
    causeDeptSeq: 0,
    causeDeptName: "",
    cause: "",
  };
}

interface Props {
  rows: QcRow[];
  onChange: (rows: QcRow[]) => void;
}

export default function QcGrid({ rows, onChange }: Props) {
  const patchRow = (rid: string, patch: Partial<QcRow>) =>
    onChange(rows.map((r) => (r._rid === rid ? { ...r, ...patch } : r)));

  return (
    <div>
      <p className="mb-2 text-[11px] text-[#7c8b9c]">
        품질관리(SS7). 저장은 P5에서 연결됩니다.
      </p>
      <ReceptionEditableGrid
        columns={COLUMNS}
        rows={rows}
        onChange={onChange}
        makeEmptyRow={emptyRow}
        ariaLabel="품질관리"
        renderCell={(row, col) => {
          if (col.key === "isFinName") {
            return (
              <CodeCombo
                table="S"
                major={1070}
                valueSeq={row.isFinSeq}
                onChange={(seq, name) => patchRow(row._rid, { isFinSeq: seq, isFinName: name })}
                width={120}
              />
            );
          }
          if (col.key === "qcCustName") {
            return (
              <CodeHelpInput
                code="qccust"
                valueSeq={row.qcCustSeq}
                valueName={row.qcCustName}
                onPick={(seq, name) => patchRow(row._rid, { qcCustSeq: seq, qcCustName: name })}
                placeholder="원인처"
              />
            );
          }
          if (col.key === "causeDeptName") {
            return (
              <CodeHelpInput
                code="dept"
                valueSeq={row.causeDeptSeq}
                valueName={row.causeDeptName}
                onPick={(seq, name) =>
                  patchRow(row._rid, { causeDeptSeq: seq, causeDeptName: name })
                }
                placeholder="원인부서"
              />
            );
          }
          return undefined;
        }}
      />
    </div>
  );
}
