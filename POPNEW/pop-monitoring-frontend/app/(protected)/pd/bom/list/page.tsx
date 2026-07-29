import type { Metadata } from "next";
import QueryScreen from "../../_shared/QueryScreen";
import { columnsFromConfig } from "../../_shared/columns";
import type { ScreenSpec } from "../../_shared/types";
import config from "../../../../../screen-config/pd-meta/pd-bom-list.json";

export const metadata: Metadata = { title: "BOM조회" };

/**
 * BOM조회 (3281 / FrmPDBOMList) — `_SPDBOMListQuery`.
 * 원본 SP에 ORDER BY가 없어 백엔드가 품명-품번 순 정렬을 부과한다(표시 안정화).
 */
const SPEC: ScreenSpec = {
  pgmSeq: 3281,
  title: "BOM조회",
  endpoint: "/api/pd/bom/list",
  sp: "_SPDBOMListQuery",
  fields: [
    { name: "itemName", label: "제품명", kind: "text", maxLength: 100 },
    { name: "itemNo", label: "제품번호", kind: "text", maxLength: 100 },
    { name: "spec", label: "규격", kind: "text", maxLength: 100 },
    { name: "itemClassSeq", label: "품목분류", kind: "int" },
    { name: "assetSeq", label: "자산분류", kind: "int" },
    { name: "planYear", label: "계획연도", kind: "text", maxLength: 4, placeholder: "YYYY", width: "w-24" },
  ],
  columns: columnsFromConfig(config),
  requireAnyOf: ["itemName", "itemNo", "spec", "itemClassSeq", "assetSeq", "planYear"],
  requireAnyOfMessage:
    "조건 없이 조회하면 전체 BOM이 나와 응답이 매우 느립니다. 조건을 최소 하나 입력하세요.",
};

export default function Page() {
  return <QueryScreen spec={SPEC} />;
}
