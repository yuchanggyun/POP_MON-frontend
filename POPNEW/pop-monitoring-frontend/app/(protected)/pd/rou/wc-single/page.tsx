import type { Metadata } from "next";
import QueryScreen from "../../_shared/QueryScreen";
import { columnsFromConfig } from "../../_shared/columns";
import type { ScreenSpec } from "../../_shared/types";
import config from "../../../../../screen-config/pd-meta/pd-rou-item-proc-wc-single.json";

export const metadata: Metadata = { title: "제품별공정별워크센터(간편)" };

/**
 * 제품별공정별워크센터(간편) (6611 / FrmPDROUItemProcWCSingle) — `_SPDROUItemProcWCSingleQuery`.
 *
 * ★ SP가 `ORDER BY M.FactUnit, C.ItemName, C.ItemNo, B.ProcNo`로 정렬한다 → 재정렬 금지.
 * ⚠ 입력 철자가 `WorkcenterSeq`(소문자 c)다 — 5403은 `WorkCenterSeq`. 백엔드가 화면별로 맞춰 보낸다.
 */
const SPEC: ScreenSpec = {
  pgmSeq: 6611,
  title: "제품별공정별워크센터(간편)",
  endpoint: "/api/pd/rou/item-proc-wc-single/list",
  sp: "_SPDROUItemProcWCSingleQuery",
  fields: [
    { name: "factUnit", label: "생산사업장", kind: "int" },
    { name: "itemClassSeq", label: "품목분류", kind: "int" },
    { name: "itemName", label: "제품명", kind: "text", maxLength: 100 },
    { name: "itemNo", label: "제품번호", kind: "text", maxLength: 100 },
    { name: "spec", label: "규격", kind: "text", maxLength: 100 },
    { name: "assyItemName", label: "조립품명", kind: "text", maxLength: 100 },
    { name: "assyItemNo", label: "조립품번", kind: "text", maxLength: 100 },
    { name: "assySpec", label: "조립규격", kind: "text", maxLength: 100 },
    { name: "procTypeSeq", label: "공정흐름유형", kind: "int" },
    { name: "procSeq", label: "공정Seq", kind: "int" },
    { name: "workCenterType", label: "WC유형", kind: "int" },
    { name: "workCenterSeq", label: "워크센터Seq", kind: "int" },
  ],
  columns: columnsFromConfig(config),
};

export default function Page() {
  return <QueryScreen spec={SPEC} />;
}
