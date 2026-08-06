"use client";
// app/(protected)/svc/process/_components/WorkOrderGrid.tsx
// 서비스처리(2000042) "정비지시내역" 탭(SS4, ControlSeq=124) — P3. 편집 UI+상태만(저장 P5).
// 컬럼(운영 실측 2026-08-06 READ-ONLY): 지시일자/업체(17001)/담당자(10009)/공임비/
// 유무상(SMinor 1061)/완료(체크)/완료일/작업명·작업번호(89008=workitem 연동).
import type { GridColumn, GridRowBase } from "../../reception/_components/ReceptionEditableGrid";
import ReceptionEditableGrid from "../../reception/_components/ReceptionEditableGrid";
import CodeHelpInput from "../../_components/lookup/CodeHelpInput";
import CodeCombo from "../../_components/lookup/CodeCombo";

export interface WorkOrderRow extends GridRowBase {
  workOrderDate: string;
  custSeq: number;
  custName: string;
  empSeq: number;
  empName: string;
  laborCost: string;
  chargeTypeSeq: number;
  chargeTypeName: string;
  isFinish: boolean;
  finishDate: string;
  workItemSeq: number;
  workItemName: string;
  workItemNo: string;
}

const COLUMNS: GridColumn<WorkOrderRow>[] = [
  { key: "workOrderDate", label: "지시일자", type: "date", width: 140 },
  { key: "custName", label: "업체명", width: 170 },
  { key: "empName", label: "담당자", width: 150 },
  { key: "workItemName", label: "작업명", width: 180 },
  { key: "workItemNo", label: "작업번호", readOnly: true, width: 130 },
  { key: "laborCost", label: "공임비", type: "number", width: 110 },
  { key: "chargeTypeName", label: "유/무상", width: 120 },
  { key: "isFinish", label: "완료", width: 60 },
  { key: "finishDate", label: "완료일", type: "date", width: 140 },
];

function emptyRow(): Omit<WorkOrderRow, "_rid"> {
  return {
    workOrderDate: "",
    custSeq: 0,
    custName: "",
    empSeq: 0,
    empName: "",
    laborCost: "",
    chargeTypeSeq: 0,
    chargeTypeName: "",
    isFinish: false,
    finishDate: "",
    workItemSeq: 0,
    workItemName: "",
    workItemNo: "",
  };
}

interface Props {
  rows: WorkOrderRow[];
  onChange: (rows: WorkOrderRow[]) => void;
}

export default function WorkOrderGrid({ rows, onChange }: Props) {
  const patchRow = (rid: string, patch: Partial<WorkOrderRow>) =>
    onChange(rows.map((r) => (r._rid === rid ? { ...r, ...patch } : r)));

  return (
    <div>
      <p className="mb-2 text-[11px] text-[#7c8b9c]">
        정비지시내역(SS4). 저장은 P5에서 연결됩니다.
      </p>
      <ReceptionEditableGrid
        columns={COLUMNS}
        rows={rows}
        onChange={onChange}
        makeEmptyRow={emptyRow}
        ariaLabel="정비지시내역"
        renderCell={(row, col) => {
          if (col.key === "custName") {
            return (
              <CodeHelpInput
                code="cust"
                valueSeq={row.custSeq}
                valueName={row.custName}
                onPick={(seq, name) => patchRow(row._rid, { custSeq: seq, custName: name })}
                placeholder="업체"
              />
            );
          }
          if (col.key === "empName") {
            return (
              <CodeHelpInput
                code="emp"
                valueSeq={row.empSeq}
                valueName={row.empName}
                onPick={(seq, name) => patchRow(row._rid, { empSeq: seq, empName: name })}
                placeholder="담당자"
              />
            );
          }
          if (col.key === "workItemName") {
            return (
              <CodeHelpInput
                code="workitem"
                valueSeq={row.workItemSeq}
                valueName={row.workItemName}
                onPick={(seq, name, extra) =>
                  patchRow(row._rid, {
                    workItemSeq: seq,
                    workItemName: name,
                    workItemNo: extra && extra.itemNo != null ? String(extra.itemNo) : "",
                  })
                }
                placeholder="작업명"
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
          if (col.key === "isFinish") {
            return (
              <span className="flex h-[28px] items-center justify-center">
                <input
                  type="checkbox"
                  aria-label="완료"
                  checked={row.isFinish}
                  onChange={(e) => patchRow(row._rid, { isFinish: e.target.checked })}
                />
              </span>
            );
          }
          return undefined;
        }}
      />
    </div>
  );
}
