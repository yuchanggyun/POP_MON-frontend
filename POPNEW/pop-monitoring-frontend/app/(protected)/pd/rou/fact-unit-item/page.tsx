import type { Metadata } from "next";
import QueryScreen from "../../_shared/QueryScreen";
import { columnsFromConfig } from "../../_shared/columns";
import type { ScreenSpec } from "../../_shared/types";
import config from "../../../../../screen-config/pd-meta/pd-rou-fact-unit-item.json";

export const metadata: Metadata = { title: "생산사업장별생산품목등록 (조회)" };

/**
 * 생산사업장별생산품목등록 (970 / FrmPDROUFactUnitItem) — `_SPDROUFactUnitItemQuery`.
 * ★ SP에 `ORDER BY`가 없어 백엔드가 사업장-품번 순 정렬을 부과한다.
 */
const SPEC: ScreenSpec = {
  pgmSeq: 970,
  title: "생산사업장별생산품목등록 (조회)",
  endpoint: "/api/pd/rou/fact-unit-item/list",
  sp: "_SPDROUFactUnitItemQuery",
  fields: [
    { name: "factUnit", label: "생산사업장", kind: "int" },
    { name: "itemClass", label: "품목분류", kind: "int" },
    { name: "itemName", label: "품목명", kind: "text", maxLength: 100 },
    { name: "itemNo", label: "품번", kind: "text", maxLength: 100 },
    { name: "spec", label: "규격", kind: "text", maxLength: 100 },
    { name: "planYear", label: "계획연도", kind: "text", maxLength: 4, placeholder: "YYYY", width: "w-24" },
  ],
  columns: columnsFromConfig(config),
  notice: "조회 전용입니다(쓰기 게이트 차단).",
};

export default function Page() {
  return <QueryScreen spec={SPEC} />;
}
