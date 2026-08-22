"use client";
// app/(protected)/svc/reception/_components/DealerReqPartsTab.tsx
// 서비스접수(2000040) 하단 "딜러요청부품" 탭 — R4. 편집 그리드(UI + 상태만).
//
// 컬럼(설계 §1.2 탭6, "그리드 16컬럼: 부품명/품번/수량/교체품/가격/총액/파츠북(FIG/KEY) 등"):
//   설계서에 명시된 것은 8개(아래)뿐이고 나머지("등")는 운영 실측으로 확정되지 않았다.
//   확정된 컬럼만 배선하고 나머지는 후속으로 남긴다(추측 컬럼 금지).
//
// ⚠ 저장 배선은 R5로 이월(브리프). 이 그리드의 저장 계약(별도 DataBlock/SP)은 미확정.
//   딜러넷 클레임카드(TB_ED_CLAIM_APPLICATION_CARD_COMMON_M_INFO)는 Save 가 RecvNo/Status 만
//   역기입하는 UPDATE-only 콜백 대상이며(discovery §1.3), 이 입력그리드의 쓰기 계약과는 별개다.
//   → UI+상태까지만. 저장/외부 파츠북(FIG/KEY) 연동은 확정 후 후속.
import type { GridColumn, GridRowBase } from "./ReceptionEditableGrid";
import ReceptionEditableGrid from "./ReceptionEditableGrid";

export interface DealerReqPartRow extends GridRowBase {
  partName: string; // 부품명
  partNo: string; // 품번
  qty: string; // 수량
  replaceItem: string; // 교체품
  price: string; // 가격
  amount: string; // 총액
  figNo: string; // 파츠북 FIG
  keyNo: string; // 파츠북 KEY
}

const COLUMNS: GridColumn<DealerReqPartRow>[] = [
  { key: "partName", label: "부품명", type: "text", width: 200 },
  { key: "partNo", label: "품번", type: "text", width: 160 },
  { key: "qty", label: "수량", type: "number", width: 90 },
  { key: "replaceItem", label: "교체품", type: "text", width: 160 },
  { key: "price", label: "가격", type: "number", width: 110 },
  { key: "amount", label: "총액", type: "number", width: 120 },
  { key: "figNo", label: "파츠북FIG", type: "text", width: 110 },
  { key: "keyNo", label: "파츠북KEY", type: "text", width: 110 },
];

function emptyRow(): Omit<DealerReqPartRow, "_rid"> {
  return {
    partName: "",
    partNo: "",
    qty: "",
    replaceItem: "",
    price: "",
    amount: "",
    figNo: "",
    keyNo: "",
  };
}

interface Props {
  rows: DealerReqPartRow[];
  onChange: (rows: DealerReqPartRow[]) => void;
}

export default function DealerReqPartsTab({ rows, onChange }: Props) {
  return (
    <div>
      <p className="mb-2 text-[11px] text-[#7c8b9c]">
        딜러요청부품. 설계서 확정 8컬럼만 배선(나머지 &ldquo;등&rdquo; 컬럼·파츠북 FIG/KEY
        외부연동·저장은 운영 실측 확정 후 R5/후속 — R5 실측 결과 원화면에도 이 그리드의 저장
        바인딩은 없음). 총액은 저장 배선 시 가격×수량 파생계산 재현 필요.
      </p>
      <ReceptionEditableGrid
        columns={COLUMNS}
        rows={rows}
        onChange={onChange}
        makeEmptyRow={emptyRow}
        ariaLabel="딜러요청부품"
      />
    </div>
  );
}
