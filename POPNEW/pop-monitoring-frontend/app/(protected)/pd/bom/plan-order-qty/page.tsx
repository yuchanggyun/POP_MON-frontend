import type { Metadata } from "next";
import QueryScreen from "../../_shared/QueryScreen";
import { columnsFromConfig } from "../../_shared/columns";
import type { ScreenSpec } from "../../_shared/types";
import config from "../../../../../screen-config/pd-meta/pd-bom-plan-order-qty.json";

export const metadata: Metadata = { title: "생산계획별 발주량산정 BOM조회" };

/**
 * 생산계획별 발주량산정 BOM조회_evdm (2003227) — `evdm_SPDSummarizedBOMPOQuery`.
 *
 * ★★ 이 화면은 **품목 기반이 아니라 생산계획 기반**이다.
 *   SP가 `_TPDMPSDailyProdPlan`을 커서로 돌며 `FETCH ... INTO @ItemSeq`로 **입력 ItemSeq를 덮어쓴다.**
 *   그래서 품목Seq 입력칸을 두지 않는다 — 넣어도 무시되므로 있으면 오해만 만든다.
 *   실질 필수는 **생산사업장 + 계획년월**이다.
 *
 * ⚠ `FactUnit = 0`은 "전체"가 아니라 **사업장 0번**이다 → 실질 0건.
 *   `(@X = '' OR ...)` 관용구에 익숙한 눈으로 보면 놓친다.
 */
const SPEC: ScreenSpec = {
  pgmSeq: 2003227,
  title: "생산계획별 발주량산정 BOM조회",
  endpoint: "/api/pd/bom/plan-order-qty",
  sp: "evdm_SPDSummarizedBOMPOQuery",
  fields: [
    {
      name: "factUnit",
      label: "생산사업장",
      kind: "int",
      required: true,
      hint: "0은 전체가 아님",
    },
    {
      name: "dateFr",
      label: "계획년월",
      kind: "text",
      required: true,
      maxLength: 6,
      placeholder: "YYYYMM",
      width: "w-24",
    },
    { name: "itemBomRev", label: "BOM차수", kind: "text", maxLength: 2, width: "w-20" },
    { name: "qty", label: "수량", kind: "decimal" },
    { name: "assetSeq", label: "자산분류", kind: "int" },
    { name: "isGroupItem", label: "그룹품목", kind: "check" },
  ],
  columns: columnsFromConfig(config),
  notice:
    "생산계획 기반 화면입니다 — 품목Seq를 넣어도 SP가 계획 커서 값으로 덮어씁니다. 생산사업장 0은 '전체'가 아니라 사업장 0번입니다.",
};

export default function Page() {
  return <QueryScreen spec={SPEC} />;
}
