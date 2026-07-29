import type { Metadata } from "next";
import QueryScreen from "../../_shared/QueryScreen";
import { columnsFromConfig } from "../../_shared/columns";
import type { ScreenSpec } from "../../_shared/types";
import config from "../../../../../screen-config/pd-meta/pd-bom-summarized-ebom.json";

export const metadata: Metadata = { title: "Summarized 설계BOM조회" };

/**
 * Summarized 설계BOM조회_evdm (2003393) — `evdm_SPDSummarizedEBOMQuery`.
 *
 * ★ 설계BOM은 **품번(ItemNo)으로 전개**한다 — SP 원문이 `EXEC EVDM_SPDEBOMSpread @PartNo = @ItemNo`.
 *   품목Seq를 정확히 줘도 항상 0건이 나온다(실측). 그래서 품번을 필수로 둔다.
 * ⚠ 원천이 ERP가 아니라 **PLM**(`EVDM_TPPLM_PART_RESULT`)이다.
 *
 * ⚠ 이 화면은 ERP 웹(`:3000`)의 `/ebom-summary`(K개발1 구현)와 **원본 화면이 같다**.
 *   두 앱이 같은 SP를 각각 호출하는 상태이며 정본 판정은 총괄 대기다.
 *   → `docs/handoff/2026-07-29-pd-web-handoff.md` §5-2
 */
const SPEC: ScreenSpec = {
  pgmSeq: 2003393,
  title: "Summarized 설계BOM조회",
  endpoint: "/api/pd/bom/summarized-ebom",
  sp: "evdm_SPDSummarizedEBOMQuery",
  fields: [
    {
      name: "itemNo",
      label: "품번",
      kind: "text",
      required: true,
      maxLength: 200,
      width: "w-48",
      hint: "전개 키",
    },
    { name: "bizUnit", label: "사업부문", kind: "text", maxLength: 50, width: "w-32" },
    { name: "serialNo", label: "호기", kind: "text", maxLength: 200, width: "w-32" },
    { name: "itemBomRev", label: "BOM차수", kind: "text", maxLength: 2, width: "w-20" },
    { name: "qty", label: "수량", kind: "decimal" },
    { name: "assetSeq", label: "자산분류", kind: "int" },
    { name: "specSeq", label: "사양Seq", kind: "int" },
    { name: "specSerl", label: "사양일련", kind: "int" },
    { name: "modelSeq", label: "기종Seq", kind: "int" },
    { name: "orderInfoSeq", label: "수주정보Seq", kind: "int" },
    { name: "isGroupItem", label: "그룹품목", kind: "check" },
  ],
  columns: columnsFromConfig(config),
  notice:
    "설계BOM은 품번(ItemNo)으로 전개합니다 — 품목Seq로는 조회되지 않습니다. 원천은 PLM 데이터입니다.",
};

export default function Page() {
  return <QueryScreen spec={SPEC} />;
}
