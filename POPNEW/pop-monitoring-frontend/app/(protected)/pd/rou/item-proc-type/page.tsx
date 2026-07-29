import type { Metadata } from "next";
import QueryScreen from "../../_shared/QueryScreen";
import { columnsFromConfig } from "../../_shared/columns";
import type { ScreenSpec } from "../../_shared/types";
import config from "../../../../../screen-config/pd-meta/pd-rou-item-proc-type.json";

export const metadata: Metadata = { title: "품목별공정흐름유형등록 (조회)" };

/**
 * 품목별공정흐름유형등록 (969 / FrmPDROUItemProcType) — `_SPDROUItemProcTypeQuery`.
 *
 * ★ SP에 `ORDER BY C.ItemNo, A.ProcRev`가 있다 → 재정렬 금지(품번-차수 순서 보존).
 * 쓰기(`POST /api/pd/rou/item-proc-type/save`)는 게이트 차단 상태이며,
 * 145(공정흐름유형)와 **같은 테이블을 갱신**하므로 동시 개방이 금지돼 있다 → 편집 UI 없음.
 */
const SPEC: ScreenSpec = {
  pgmSeq: 969,
  title: "품목별공정흐름유형등록 (조회)",
  endpoint: "/api/pd/rou/item-proc-type/list",
  sp: "_SPDROUItemProcTypeQuery",
  fields: [
    { name: "procTypeName", label: "공정흐름유형", kind: "text", maxLength: 50, width: "w-40" },
    { name: "itemName", label: "품목명", kind: "text", maxLength: 100 },
    { name: "itemNo", label: "품번", kind: "text", maxLength: 100 },
    { name: "spec", label: "규격", kind: "text", maxLength: 100 },
    { name: "itemLClass", label: "대분류", kind: "int" },
    { name: "itemMClass", label: "중분류", kind: "int" },
    { name: "itemSClass", label: "소분류", kind: "int" },
  ],
  columns: columnsFromConfig(config),
  notice: "조회 전용입니다. 품번-차수 순서는 원본 SP 정렬을 보존합니다.",
};

export default function Page() {
  return <QueryScreen spec={SPEC} />;
}
