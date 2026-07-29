import type { Metadata } from "next";
import QueryScreen from "../../_shared/QueryScreen";
import { columnsFromConfig } from "../../_shared/columns";
import type { ScreenSpec } from "../../_shared/types";
import config from "../../../../../screen-config/pd-meta/pd-bom-summarized.json";

export const metadata: Metadata = { title: "Summarized BOM조회" };

/**
 * Summarized BOM조회 (964 / FrmPDSummarizedBOM) — `_SPDSummarizedBOMQuery`.
 *
 * 내부에서 `_SPDBOMSpread`로 BOM을 전개하므로 **무거운 조회**다.
 * ★ SP `ORDER BY A.BOMLevelText` → 레벨 순서 보존(재정렬 금지).
 * ⚠ 입력 철자가 `ItemBomRev`(소문자 om)다 — 역전개(963)는 `ItemBOMRev`. 백엔드가 화면별로 맞춰 보낸다.
 */
const SPEC: ScreenSpec = {
  pgmSeq: 964,
  title: "Summarized BOM조회",
  endpoint: "/api/pd/bom/summarized",
  sp: "_SPDSummarizedBOMQuery",
  fields: [
    { name: "itemSeq", label: "품목Seq", kind: "int", required: true },
    { name: "itemBomRev", label: "BOM차수", kind: "text", maxLength: 2, width: "w-20" },
    { name: "qty", label: "수량", kind: "decimal", hint: "빈값=1" },
    { name: "assetSeq", label: "자산분류", kind: "int" },
    { name: "isGroupItem", label: "그룹품목", kind: "check" },
  ],
  columns: columnsFromConfig(config),
  notice: "BOM 전개(_SPDBOMSpread) 조회라 응답이 느릴 수 있습니다. 레벨 순서는 원본 정렬을 보존합니다.",
};

export default function Page() {
  return <QueryScreen spec={SPEC} />;
}
