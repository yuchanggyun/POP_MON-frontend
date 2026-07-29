import type { Metadata } from "next";
import QueryScreen from "../../_shared/QueryScreen";
import { columnsFromConfig } from "../../_shared/columns";
import type { ScreenSpec } from "../../_shared/types";
import config from "../../../../../screen-config/pd-meta/pd-bom-revers.json";

export const metadata: Metadata = { title: "BOM역전개조회" };

/**
 * BOM역전개조회 (963 / FrmPDReversBOM) — `_SPDReversBOMQuery`.
 *
 * ★ SP가 `ORDER BY A.TextLevel`로 **트리 순서**를 만든다 → 백엔드·프론트 모두 재정렬하지 않는다.
 *   여기서 정렬 기능을 붙이면 부모-자식 계층이 무너져 원본과 다른 화면이 된다.
 * ItemSeq 는 백엔드가 필수로 막는다(없으면 SP가 전 품목을 역전개한다).
 */
const SPEC: ScreenSpec = {
  pgmSeq: 963,
  title: "BOM역전개조회",
  endpoint: "/api/pd/bom/revers",
  sp: "_SPDReversBOMQuery",
  fields: [
    { name: "itemSeq", label: "품목Seq", kind: "int", required: true },
    {
      name: "itemBomRev",
      label: "BOM차수",
      kind: "text",
      maxLength: 4,
      width: "w-20",
      hint: "빈값=00",
    },
    { name: "stdQty", label: "기준수량", kind: "decimal", hint: "빈값=1" },
  ],
  columns: columnsFromConfig(config),
  notice: "트리(레벨) 순서는 원본 SP 정렬을 그대로 보존합니다 — 열 정렬을 제공하지 않습니다.",
};

export default function Page() {
  return <QueryScreen spec={SPEC} />;
}
