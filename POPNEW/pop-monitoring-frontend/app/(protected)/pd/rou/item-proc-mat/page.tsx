import type { Metadata } from "next";
import QueryScreen from "../../_shared/QueryScreen";
import { columnsFromConfig } from "../../_shared/columns";
import type { ScreenSpec } from "../../_shared/types";
import config from "../../../../../screen-config/pd-meta/pd-rou-item-proc-mat-list.json";

export const metadata: Metadata = { title: "제품별공정별소요자재조회" };

/**
 * 제품별공정별소요자재조회 (5402 / FrmPDROUItemProcMatList) — `_SPDROUItemProcMatListQuery`.
 *
 * ★★ **조건 없이 조회하면 DB에서 타임아웃한다** — 운영 실측 30.4초 후 500.
 *   `_TPDROUItemProcMat` 197,361행 × 다중 조인이며, **원본 화면도 동일**하다(SP가 같다).
 *   백엔드는 조건을 강제하지 않는다 — 원본이 허용하는 조작을 서버가 막으면 동등성이 깨지기 때문이다.
 *   그래서 **조건 강제는 이 화면(프론트)의 책임**이다. requireAnyOf 로 최소 1개를 요구한다.
 *
 * ★ SP `ORDER BY B.ItemNo, A.BOMRev, A.ProcRev, M.ProcNo` → 재정렬 금지.
 * ⚠ `ProcRev`가 여기선 **int**다(5403은 nchar(2)). 화면마다 타입이 다르다.
 */
const SPEC: ScreenSpec = {
  pgmSeq: 5402,
  title: "제품별공정별소요자재조회",
  endpoint: "/api/pd/rou/item-proc-mat/list",
  sp: "_SPDROUItemProcMatListQuery",
  fields: [
    { name: "factUnit", label: "생산사업장", kind: "int" },
    { name: "itemClassSeq", label: "품목분류", kind: "int" },
    { name: "procSeq", label: "공정Seq", kind: "int" },
    { name: "bomRev", label: "BOM차수", kind: "text", maxLength: 2, width: "w-20" },
    { name: "procRev", label: "공정차수", kind: "int", width: "w-20" },
    { name: "itemName", label: "제품명", kind: "text", maxLength: 100 },
    { name: "itemNo", label: "제품번호", kind: "text", maxLength: 100 },
    { name: "spec", label: "규격", kind: "text", maxLength: 100 },
    { name: "matItemName", label: "자재명", kind: "text", maxLength: 100 },
    { name: "matItemNo", label: "자재번호", kind: "text", maxLength: 100 },
    { name: "matSpec", label: "자재규격", kind: "text", maxLength: 100 },
    { name: "assetSeq", label: "자산분류", kind: "int" },
  ],
  columns: columnsFromConfig(config),
  requireAnyOf: [
    "factUnit",
    "itemClassSeq",
    "procSeq",
    "bomRev",
    "procRev",
    "itemName",
    "itemNo",
    "spec",
    "matItemName",
    "matItemNo",
    "matSpec",
    "assetSeq",
  ],
  requireAnyOfMessage:
    "조건 없이 조회하면 DB에서 타임아웃합니다(운영 실측 30초 초과, 원본 화면도 동일). 조건을 최소 하나 입력하세요.",
  notice:
    "대용량 화면입니다(소요자재 19.7만행). 조건 없이는 조회할 수 없습니다 — 원본 SP가 30초 안에 응답하지 못합니다.",
};

export default function Page() {
  return <QueryScreen spec={SPEC} />;
}
