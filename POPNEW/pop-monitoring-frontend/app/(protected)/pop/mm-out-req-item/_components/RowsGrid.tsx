// app/(protected)/pop/mm-out-req-item/_components/RowsGrid.tsx
// 원화면 2002757 그리드 정의(_TCAPgmSheets ControlSeq=24)의 Col 순서를 그대로 따른다.
//
// 원화면 정의 68컬럼 중 SP 결과셋에 없는 8컬럼(대체품번/대체품명/대체투입수량/총투입수량/
// 대체아이템수/미투입수량/재고금액/납품거래처)은 화면 Lua가 별도로 채우는 것으로 추정되며
// 1차 범위 제외다. (납품거래처 누락은 parity int spec이 검출 — recon §3.4)
//
// 내부코드 컬럼(OutReqSeq/ItemSeq/PJTSeq 등)은 원화면과 동일하게 기본 숨김이며,
// 상단 토글로만 노출한다.
import type { Row } from "../_lib/api";

type Align = "left" | "right" | "center";

interface Column {
  key: keyof Row & string;
  caption: string;
  align: Align;
  /** 원화면에서 숨김 처리된 내부코드 컬럼 */
  internal?: boolean;
}

/** 원화면 Col 순서 (그리드 정의 실측). '선택' 체크박스는 조회 전용이라 제외 */
export const COLUMNS: Column[] = [
  { key: "isConfirm", caption: "확정", align: "center" },
  { key: "isStop", caption: "중단", align: "center" },
  { key: "isStopRemark", caption: "중단사유", align: "left" },
  { key: "progStatus", caption: "진행상태", align: "left" },
  { key: "factUnitName", caption: "생산사업장", align: "left" },
  { key: "reqDate", caption: "요청일", align: "center" },
  { key: "outReqNo", caption: "요청번호", align: "left" },
  { key: "deptName", caption: "요청부서", align: "left" },
  { key: "empName", caption: "요청자", align: "left" },
  { key: "workOrderNo", caption: "작업지시번호", align: "left" },
  { key: "prodPlanNo", caption: "생산계획번호", align: "left" },
  { key: "procName", caption: "공정", align: "left" },
  { key: "outWHName", caption: "출고창고", align: "left" },
  { key: "inWHName", caption: "입고창고", align: "left" },
  { key: "pjtName", caption: "프로젝트", align: "left" },
  { key: "pjtNo", caption: "프로젝트번호", align: "left" },
  { key: "wbsName", caption: "WBS", align: "left" },
  { key: "assyItemName", caption: "공정품명", align: "left" },
  { key: "assyItemNo", caption: "공정품번", align: "left" },
  { key: "memo6", caption: "결품", align: "center" },
  { key: "outCheck", caption: "대체자재", align: "center" },
  { key: "assyItemSpec", caption: "규격", align: "left" },
  { key: "assyUnitName", caption: "단위", align: "center" },
  { key: "orderQty", caption: "작업지시수량", align: "right" },
  { key: "workDate", caption: "작업일", align: "center" },
  { key: "itemName", caption: "자재명", align: "left" },
  { key: "itemNo", caption: "자재번호", align: "left" },
  { key: "spec", caption: "자재규격", align: "left" },
  { key: "unitName", caption: "단위", align: "center" },
  { key: "qty", caption: "출고요청수량", align: "right" },
  { key: "progQty", caption: "출고수량", align: "right" },
  { key: "leftQty", caption: "미출고수량", align: "right" },
  { key: "useTypeName", caption: "출고구분", align: "left" },
  { key: "remark", caption: "비고", align: "left" },
  { key: "workCenterName", caption: "워크센터", align: "left" },
  // ⚠ 원화면 그리드 정의는 '호기From'↔ModelTo, '호기To'↔ModelFrom 으로 뒤바뀌어 있다.
  //   웹은 캡션과 데이터가 맞도록 바로잡았다. (recon 기록 — 원화면 정의 오류로 추정)
  { key: "modelFrom", caption: "호기From", align: "left" },
  { key: "modelTo", caption: "호기To", align: "left" },
  { key: "itemClassName", caption: "기종", align: "left" },
  { key: "stockQty", caption: "현재고", align: "right" },
  { key: "productDate", caption: "생산일자", align: "center" },
  { key: "inQty", caption: "투입수량", align: "right" },
  { key: "bomRemark", caption: "BOM 비고", align: "left" },
  { key: "location", caption: "Location", align: "left" },
  { key: "custName1", caption: "거래처", align: "left" },
  { key: "price", caption: "단가", align: "right" },
  { key: "amt", caption: "금액", align: "right" },
  { key: "consignedMatYN", caption: "무상사급", align: "center" },
  // --- 내부코드 (원화면 숨김 컬럼) ---
  { key: "outReqSeq", caption: "출고요청내부코드", align: "right", internal: true },
  {
    key: "outReqGoodSerl",
    caption: "출고요청공정품순번",
    align: "right",
    internal: true,
  },
  {
    key: "outReqItemSerl",
    caption: "출고요청자재순번",
    align: "right",
    internal: true,
  },
  { key: "itemSeq", caption: "품목내부코드", align: "right", internal: true },
  { key: "useType", caption: "출고구분코드", align: "right", internal: true },
  { key: "deptSeq", caption: "요청부서코드", align: "right", internal: true },
  { key: "factUnit", caption: "생산사업장코드", align: "right", internal: true },
  { key: "pjtSeq", caption: "프로젝트내부코드", align: "right", internal: true },
  { key: "wbsSeq", caption: "WBS내부코드", align: "right", internal: true },
  {
    key: "progStatusSeq",
    caption: "진행상태코드",
    align: "right",
    internal: true,
  },
  { key: "outWHSeq", caption: "출고창고코드", align: "right", internal: true },
  { key: "inWHSeq", caption: "입고창고내부코드", align: "right", internal: true },
  {
    key: "workCenterSeq",
    caption: "워크센터코드",
    align: "right",
    internal: true,
  },
  { key: "workOrderSeq", caption: "작업지시Seq", align: "right", internal: true },
  {
    key: "workOrderSerl",
    caption: "작업지시Serl",
    align: "right",
    internal: true,
  },
  { key: "goodItemSeq", caption: "공정품내부코드", align: "right", internal: true },
  { key: "realLotNo", caption: "실Lot번호", align: "left", internal: true },
  { key: "matOutTypeName", caption: "출고유형", align: "left", internal: true },
  { key: "isReturn", caption: "반품여부", align: "center", internal: true },
  { key: "idxNo", caption: "행번호", align: "right", internal: true },
];

/** 'YYYYMMDD' → 'YYYY-MM-DD' (표시용. 데이터는 문자열 그대로 유지) */
function formatYmd(v: string): string {
  return /^\d{8}$/.test(v) ? `${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6)}` : v;
}

const DATE_KEYS = new Set(["reqDate", "workDate", "productDate"]);
const CHECK_KEYS = new Set([
  "isConfirm",
  "isStop",
  "memo6",
  "outCheck",
  "consignedMatYN",
  "isReturn",
]);

function cellText(row: Row, col: Column): string {
  const v = row[col.key];
  if (v === null || v === undefined) return "";
  if (typeof v === "number") {
    return col.align === "right" ? v.toLocaleString("ko-KR") : String(v);
  }
  const str = String(v);
  if (DATE_KEYS.has(col.key)) return formatYmd(str);
  // 원화면 체크박스 컬럼: '1'=체크, '0'/공백=미체크
  if (CHECK_KEYS.has(col.key)) return str === "1" ? "✓" : "";
  return str;
}

const ALIGN_CLASS: Record<Align, string> = {
  left: "text-left",
  right: "text-right",
  center: "text-center",
};

export default function RowsGrid({
  rows,
  showInternal = false,
}: {
  rows: Row[];
  showInternal?: boolean;
}) {
  const columns = showInternal ? COLUMNS : COLUMNS.filter((c) => !c.internal);

  return (
    <div className="min-h-0 flex-1 overflow-auto rounded border border-zinc-200 bg-white">
      <table className="w-full border-collapse text-sm">
        <thead className="sticky top-0 z-10 bg-zinc-100">
          <tr>
            {columns.map((c) => (
              <th
                key={c.key}
                className={`border-b border-zinc-200 px-2 py-1.5 font-semibold whitespace-nowrap ${ALIGN_CLASS[c.align]}`}
              >
                {c.caption}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr
              key={`${row.outReqSeq ?? "x"}-${row.outReqGoodSerl ?? "x"}-${row.outReqItemSerl ?? "x"}-${i}`}
              className="odd:bg-white even:bg-zinc-50 hover:bg-amber-50"
            >
              {columns.map((c) => (
                <td
                  key={c.key}
                  className={`border-b border-zinc-100 px-2 py-1 whitespace-nowrap ${ALIGN_CLASS[c.align]}`}
                >
                  {cellText(row, c)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
