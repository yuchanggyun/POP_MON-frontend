"use client";
// app/(protected)/svc/reception/_components/ShipReqPartsTab.tsx
// 서비스접수(2000040) 하단 "출고요청부품" 탭 — R4. 편집 그리드(UI + 상태만).
//
// 컬럼(설계 §1.2 탭4): 요청구분(CODEHELP)/품명/품번/수량/요청일.
//
// ⚠ 저장 배선은 R5로 이월(브리프). 이 그리드의 저장 DataBlock/SP 계약은 운영 실측으로
//   확정되지 않았다 — 마스터 저장계약(§1.4)은 DataBlock1(마스터)만 확정이고, 이 부품행이
//   별도 DataBlock 인지 별도 ItemSave SP 인지 미확정. 확정 전까지 UI+상태까지만 한다.
// ⚠ 요청구분(CODEHELP): svc lookup 화이트리스트(cust/item/emp/… 13종)에 "요청구분" 코드가
//   없다. 어떤 CODEHELP/minor 인지 운영 실측으로 확정되기 전까지 **텍스트 입력**으로 둔다
//   (추측 배선 금지). CODEHELP 승격은 코드 종류 확정 후 후속.
import type { GridColumn, GridRowBase } from "./ReceptionEditableGrid";
import ReceptionEditableGrid from "./ReceptionEditableGrid";

export interface ShipReqPartRow extends GridRowBase {
  reqType: string; // 요청구분 — CODEHELP 미확정, 텍스트
  itemName: string; // 품명
  itemNo: string; // 품번
  qty: string; // 수량
  reqDate: string; // 요청일
}

const COLUMNS: GridColumn<ShipReqPartRow>[] = [
  { key: "reqType", label: "요청구분", type: "text", width: 140 },
  { key: "itemName", label: "품명", type: "text", width: 200 },
  { key: "itemNo", label: "품번", type: "text", width: 160 },
  { key: "qty", label: "수량", type: "number", width: 100 },
  { key: "reqDate", label: "요청일", type: "date", width: 150 },
];

function emptyRow(): Omit<ShipReqPartRow, "_rid"> {
  return { reqType: "", itemName: "", itemNo: "", qty: "", reqDate: "" };
}

interface Props {
  rows: ShipReqPartRow[];
  onChange: (rows: ShipReqPartRow[]) => void;
}

export default function ShipReqPartsTab({ rows, onChange }: Props) {
  return (
    <div>
      <p className="mb-2 text-[11px] text-[#7c8b9c]">
        출고요청부품. 저장은 R5(저장 DataBlock/SP 계약 운영 실측 확정 후)에서 연결됩니다.
        요청구분 CODEHELP 는 코드 종류 확정 후 승격됩니다(현재 텍스트).
      </p>
      <ReceptionEditableGrid
        columns={COLUMNS}
        rows={rows}
        onChange={onChange}
        makeEmptyRow={emptyRow}
        ariaLabel="출고요청부품"
      />
    </div>
  );
}
