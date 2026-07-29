import type { Metadata } from "next";
import QueryScreen from "../../_shared/QueryScreen";
import { columnsFromConfig } from "../../_shared/columns";
import type { ScreenSpec } from "../../_shared/types";
import config from "../../../../../screen-config/pd-meta/pd-rou-item-proc-wc-list.json";

export const metadata: Metadata = { title: "제품별공정별워크센터조회" };

/**
 * 제품별공정별워크센터조회 (5403 / FrmPDROUItemProcWCList) — `_SPDROUItemProcWCListQuery`.
 *
 * ★ SP에 `ORDER BY`가 **없다** → 백엔드가 품번-차수-공정번호 정렬을 부과한다(5402와 정반대).
 * ⚠ 같은 계열인데 타입이 뒤바뀐다: 여기선 `ProcRev` nchar(2) · `BOMRev` nvarchar(20).
 * 5402와 달리 조건 없이도 응답한다 — 계열이 같아도 비용이 다르다.
 */
const SPEC: ScreenSpec = {
  pgmSeq: 5403,
  title: "제품별공정별워크센터조회",
  endpoint: "/api/pd/rou/item-proc-wc/list",
  sp: "_SPDROUItemProcWCListQuery",
  fields: [
    { name: "factUnit", label: "생산사업장", kind: "int" },
    { name: "itemClassSeq", label: "품목분류", kind: "int" },
    { name: "procSeq", label: "공정Seq", kind: "int" },
    { name: "workCenterType", label: "WC유형", kind: "int" },
    { name: "workCenterSeq", label: "워크센터Seq", kind: "int" },
    { name: "procRev", label: "공정차수", kind: "text", maxLength: 2, width: "w-20" },
    { name: "bomRev", label: "BOM차수", kind: "text", maxLength: 20, width: "w-24" },
    { name: "itemSeq", label: "품목Seq", kind: "int" },
    { name: "itemName", label: "제품명", kind: "text", maxLength: 100 },
    { name: "itemNo", label: "제품번호", kind: "text", maxLength: 100 },
    { name: "spec", label: "규격", kind: "text", maxLength: 100 },
    { name: "isNotReg", label: "미등록만", kind: "check" },
  ],
  columns: columnsFromConfig(config),
};

export default function Page() {
  return <QueryScreen spec={SPEC} />;
}
