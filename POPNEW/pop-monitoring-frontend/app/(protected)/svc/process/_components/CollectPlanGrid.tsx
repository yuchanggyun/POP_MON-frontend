"use client";
// app/(protected)/svc/process/_components/CollectPlanGrid.tsx
// 서비스처리(2000042) "수금예정사항" 탭(SS5, ControlSeq=101) — P3. 편집 UI+상태만.
//
// ⚠ 운영 시트 메타 실측(2026-08-06 READ-ONLY): 이 시트의 6컬럼은 **전부 DataFieldName 이
//   자리표시('1'~'6')로 미바인딩**이다(다른 시트와 달리 실필드 결선 없음) — 원화면에서도
//   데이터 결선이 없는 표시용/레거시 시트일 가능성이 높다. 저장 대상 여부는 P5 저장계약
//   discovery(SP DataBlock 대조)에서 확정하며, 그 전까지 순수 로컬 입력 그리드로만 재현한다.
import type { GridColumn, GridRowBase } from "../../reception/_components/ReceptionEditableGrid";
import ReceptionEditableGrid from "../../reception/_components/ReceptionEditableGrid";

export interface CollectPlanRow extends GridRowBase {
  amtKind: string; // 금액구분
  planRound: string; // 예정회차
  planDate: string; // 입금예정일
  planAmt: string; // 입금예정액
  amtType: string; // 금액종류
  billPlanDate: string; // 어음결제예정일
}

const COLUMNS: GridColumn<CollectPlanRow>[] = [
  { key: "amtKind", label: "금액구분", width: 130 },
  { key: "planRound", label: "예정회차", type: "number", width: 90 },
  { key: "planDate", label: "입금예정일", type: "date", width: 140 },
  { key: "planAmt", label: "입금예정액", type: "number", width: 130 },
  { key: "amtType", label: "금액종류", width: 130 },
  { key: "billPlanDate", label: "어음결제예정일", type: "date", width: 150 },
];

function emptyRow(): Omit<CollectPlanRow, "_rid"> {
  return { amtKind: "", planRound: "", planDate: "", planAmt: "", amtType: "", billPlanDate: "" };
}

interface Props {
  rows: CollectPlanRow[];
  onChange: (rows: CollectPlanRow[]) => void;
}

export default function CollectPlanGrid({ rows, onChange }: Props) {
  return (
    <div>
      <p className="mb-2 rounded-[3px] border border-[#e0d3a8] bg-[#fdf8e8] px-2.5 py-1.5 text-[11px] text-[#8a6d1f]">
        수금예정사항(SS5) — 원화면 시트가 실필드 미바인딩(자리표시 컬럼)으로 실측됐습니다.
        저장 대상 여부는 P5 저장계약 확정 시 판정합니다(현재 로컬 입력만).
      </p>
      <ReceptionEditableGrid
        columns={COLUMNS}
        rows={rows}
        onChange={onChange}
        makeEmptyRow={emptyRow}
        ariaLabel="수금예정사항"
      />
    </div>
  );
}
