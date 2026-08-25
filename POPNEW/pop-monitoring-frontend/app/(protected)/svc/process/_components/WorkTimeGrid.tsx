"use client";
// app/(protected)/svc/process/_components/WorkTimeGrid.tsx
// 서비스처리(2000042) "작업시간" 탭(SS1, ControlSeq=49) — P2. 편집 그리드(UI+상태만, 저장 P5).
//
// 컬럼(운영 _TCAPgmSheets 실측 2026-08-06 READ-ONLY): 작업자(EmpSeq CODEHELP 10009),
// 작업시작일/종료일·시작/종료시간, 공수(ManWork), 공수단위(UMinor 10016 콤보),
// 작업명(CODEHELP 89008=AS서비스 품목군 → lookup workitem), 비고.
//
// ⚠ 원화면 시트 메타의 필드↔라벨이 뒤집혀 있다(실측): WorkDateTo 컬럼의 Title이 "작업시작일",
//   WorkDateFr 이 "작업종료일"(시간도 동일). 웹은 **라벨 기준**(사용자가 보는 의미)으로 상태
//   키를 두고, 저장(P5) 시 원 필드명(To=시작/Fr=종료)으로 매핑한다 — 매핑 근거는 이 주석.
import type { GridColumn, GridRowBase } from "../../reception/_components/ReceptionEditableGrid";
import ReceptionEditableGrid from "../../reception/_components/ReceptionEditableGrid";
import CodeHelpInput from "../../_components/lookup/CodeHelpInput";
import CodeCombo from "../../_components/lookup/CodeCombo";

export interface WorkTimeRow extends GridRowBase {
  /** 수정 로드된 기존 행의 ProcWorkSeq. 신규 행은 없음. */
  rowSeq?: number;
  workEmpSeq: number; // 작업자 SEQ(숨김)
  workEmpName: string;
  workStartDate: string; // → 저장 시 WorkDateTo (원화면 라벨-필드 역전, 상단 주석)
  workEndDate: string; // → WorkDateFr
  workStartTime: string; // → WorkTimeTo
  workEndTime: string; // → WorkTimeFr
  manWork: string; // 공수
  manWorkUnitSeq: number; // 공수단위 SEQ (UMinor 10016)
  manWorkUnitName: string;
  workItemSeq: number; // 작업명 SEQ (89008)
  workItemName: string;
  workItemNo: string; // 작업번호(선택 연동)
  remark: string;
}

const COLUMNS: GridColumn<WorkTimeRow>[] = [
  { key: "workEmpName", label: "작업자", width: 150 },
  { key: "workStartDate", label: "작업시작일", type: "date", width: 140 },
  { key: "workEndDate", label: "작업종료일", type: "date", width: 140 },
  { key: "workStartTime", label: "작업시작시간", width: 110 },
  { key: "workEndTime", label: "작업종료시간", width: 110 },
  { key: "manWork", label: "공수", type: "number", width: 90 },
  { key: "manWorkUnitName", label: "공수단위", width: 130 },
  { key: "workItemName", label: "작업명", width: 180 },
  { key: "workItemNo", label: "작업번호", readOnly: true, width: 130 },
  { key: "remark", label: "비고", width: 200 },
];

function emptyRow(): Omit<WorkTimeRow, "_rid"> {
  return {
    workEmpSeq: 0,
    workEmpName: "",
    workStartDate: "",
    workEndDate: "",
    workStartTime: "",
    workEndTime: "",
    manWork: "",
    manWorkUnitSeq: 0,
    manWorkUnitName: "",
    workItemSeq: 0,
    workItemName: "",
    workItemNo: "",
    remark: "",
  };
}

const TIME_CELL_CLS =
  "h-[28px] w-full min-w-[64px] rounded-[3px] border border-[#c3cedb] bg-white px-1.5 text-[12px] text-[#1c2b3a] outline-none focus:border-[#1e5fb4] focus:ring-2 focus:ring-[#1e5fb4]/15";

interface Props {
  rows: WorkTimeRow[];
  onChange: (rows: WorkTimeRow[]) => void;
}

export default function WorkTimeGrid({ rows, onChange }: Props) {
  const patchRow = (rid: string, patch: Partial<WorkTimeRow>) =>
    onChange(rows.map((r) => (r._rid === rid ? { ...r, ...patch } : r)));

  return (
    <div>
      <p className="mb-2 text-[11px] text-[#7c8b9c]">
        작업시간(SS1). 저장은 P5(다단 체인)에서 연결됩니다.
      </p>
      <ReceptionEditableGrid
        columns={COLUMNS}
        rows={rows}
        onChange={onChange}
        makeEmptyRow={emptyRow}
        ariaLabel="작업시간"
        renderCell={(row, col, update) => {
          if (col.key === "workEmpName") {
            return (
              <CodeHelpInput
                code="emp"
                valueSeq={row.workEmpSeq}
                valueName={row.workEmpName}
                onPick={(seq, name) => patchRow(row._rid, { workEmpSeq: seq, workEmpName: name })}
                placeholder="작업자"
              />
            );
          }
          if (col.key === "manWorkUnitName") {
            return (
              <CodeCombo
                table="U"
                major={10016}
                valueSeq={row.manWorkUnitSeq}
                onChange={(seq, name) =>
                  patchRow(row._rid, { manWorkUnitSeq: seq, manWorkUnitName: name })
                }
                width={120}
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
                    workItemNo:
                      extra && extra.itemNo != null ? String(extra.itemNo) : "",
                  })
                }
                placeholder="작업명"
              />
            );
          }
          if (col.key === "workStartTime" || col.key === "workEndTime") {
            return (
              <input
                type="time"
                className={TIME_CELL_CLS}
                value={String(row[col.key] ?? "")}
                onChange={(e) => update(e.target.value)}
              />
            );
          }
          return undefined;
        }}
      />
    </div>
  );
}
