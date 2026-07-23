// app/(protected)/pop/plan-result/_components/RowsGrid.tsx
// 원화면 그리드 1:1 — 브리프 C표의 컬럼·캡션 순서 그대로.
import type { AuxRow, Row } from "../_lib/api";

export interface GridColumn<T> {
  key: keyof T & string;
  caption: string;
  align?: "left" | "right";
}

/** 브리프 C-1표(§6b ColSeq 1~25) 캡션·순서 그대로 — SSNew 결과그리드 */
export const ROWS_COLUMNS: GridColumn<Row>[] = [
  { key: "prodPlanSeq", caption: "생산계획Seq", align: "right" },
  { key: "prodPlanNo", caption: "생산계획번호" },
  { key: "poPProcSeq", caption: "공정POP계획내부코드", align: "right" },
  { key: "modelName", caption: "기종" },
  { key: "serialNo", caption: "호기" },
  { key: "itemNo", caption: "품번" },
  { key: "itemName", caption: "품명" },
  { key: "templateSeq", caption: "공정템플릿내부코드", align: "right" },
  { key: "templateName", caption: "공정템플릿명" },
  { key: "templatProcNo", caption: "공정템플릿공정흐름순서", align: "right" },
  { key: "templatToProcNo", caption: "공정템플릿공정흐름후속순서", align: "right" },
  { key: "procTypeSeq", caption: "공정흐름내부코드", align: "right" },
  { key: "procTypeName", caption: "공정흐름유형" },
  { key: "procTypeProcNo", caption: "공정흐름내부공정순서", align: "right" },
  { key: "procTypeToProcNo", caption: "공정흐름내부공정후속순서", align: "right" },
  { key: "procSeq", caption: "공정내부코드", align: "right" },
  { key: "procName", caption: "공정명" },
  { key: "stdWorkTime", caption: "공수", align: "right" },
  { key: "srtDate", caption: "작업시작일자" },
  { key: "srtTime", caption: "시작시간" },
  { key: "endDate", caption: "작업종료일자" },
  { key: "endTime", caption: "종료시간" },
  { key: "remark", caption: "생산계획비고" },
  { key: "procLocSeq", caption: "ProcLocSeq", align: "right" },
  { key: "procLocName", caption: "공정로케이션" },
];

/**
 * 브리프 C-2표 — §6b 컬럼정의/캡션 없음(GridCanvasC16). 필드명을 그대로 캡션으로
 * 사용한다(추정 캡션을 임의로 붙이지 않음). 실렌더 여부 Task 7 판정 대기 — 하단
 * 접이식 섹션에서만 노출.
 */
export const AUX_ROWS_COLUMNS: GridColumn<AuxRow>[] = [
  { key: "poPProcSeq", caption: "PoPProcSeq", align: "right" },
  { key: "prodPlanSeq", caption: "ProdPlanSeq", align: "right" },
  { key: "prodPlanNo", caption: "ProdPlanNo" },
  { key: "factUnit", caption: "FactUnit", align: "right" },
  { key: "factUnitName", caption: "FactUnitName" },
  { key: "itemSeq", caption: "ItemSeq", align: "right" },
  { key: "itemNo", caption: "ItemNo" },
  { key: "itemName", caption: "ItemName" },
  { key: "prodQty", caption: "ProdQty", align: "right" },
  { key: "srtDate", caption: "SrtDate" },
  { key: "endDate", caption: "EndDate" },
  { key: "itemClassSeq", caption: "ItemClassSeq", align: "right" },
  { key: "itemClassMName", caption: "ItemClassMName" },
  { key: "modelSeq", caption: "ModelSeq", align: "right" },
  { key: "modelName", caption: "ModelName" },
  { key: "serialNo", caption: "SerialNo" },
  { key: "templateSeq", caption: "TemplateSeq", align: "right" },
  { key: "templateName", caption: "TemplateName" },
  { key: "procSrtDate", caption: "ProcSrtDate" },
  { key: "shipDate", caption: "ShipDate" },
];

export default function RowsGrid<T extends Record<string, unknown>>({
  rows,
  columns,
}: {
  rows: T[];
  columns: GridColumn<T>[];
}) {
  return (
    <div className="min-h-0 flex-1 overflow-auto rounded border border-zinc-200 bg-white">
      <table className="w-full border-collapse text-sm">
        <thead className="sticky top-0 bg-zinc-100">
          <tr>
            {columns.map((c) => (
              <th key={c.key} className="border-b border-zinc-200 px-2 py-1.5 text-left font-semibold">
                {c.caption}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i} className="odd:bg-white even:bg-zinc-50">
              {columns.map((c) => (
                <td
                  key={c.key}
                  className={`border-b border-zinc-100 px-2 py-1 ${c.align === "right" ? "text-right tabular-nums" : ""}`}
                >
                  {String(row[c.key] ?? "")}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
