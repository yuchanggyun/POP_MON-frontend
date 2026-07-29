import type { Metadata } from "next";
import QueryScreen from "../../_shared/QueryScreen";
import { columnsFromConfig } from "../../_shared/columns";
import type { ScreenSpec } from "../../_shared/types";
import config from "../../../../../screen-config/pd-meta/pd-bom-summarized-evdm.json";

export const metadata: Metadata = { title: "Summarized BOM조회_evdm" };

/**
 * Summarized BOM조회_evdm (2002937 / FrmPDSummarizedBOM_evdm) — `evdm_SPDSummarizedBOMQuery`.
 *
 * 표준판(964)과 입력은 같지만 **SP·ServiceSeq가 별개**다. 같은 화면으로 합치지 않는다
 * — 원본이 별개 프로그램이고 출력이 달라질 수 있다.
 */
const SPEC: ScreenSpec = {
  pgmSeq: 2002937,
  title: "Summarized BOM조회_evdm",
  endpoint: "/api/pd/bom/summarized-evdm",
  sp: "evdm_SPDSummarizedBOMQuery",
  fields: [
    { name: "itemSeq", label: "품목Seq", kind: "int", required: true },
    { name: "itemBomRev", label: "BOM차수", kind: "text", maxLength: 2, width: "w-20" },
    { name: "qty", label: "수량", kind: "decimal", hint: "빈값=1" },
    { name: "assetSeq", label: "자산분류", kind: "int" },
    { name: "isGroupItem", label: "그룹품목", kind: "check" },
  ],
  columns: columnsFromConfig(config),
  notice: "EVDM 변형 화면입니다(표준 964와 SP가 다릅니다). 레벨 순서는 원본 정렬을 보존합니다.",
};

export default function Page() {
  return <QueryScreen spec={SPEC} />;
}
