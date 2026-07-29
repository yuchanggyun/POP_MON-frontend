import type { Metadata } from "next";
import Client, { type AuthorityMode } from "./Client";
import { columnsFromConfig } from "../../_shared/columns";
import type { FieldSpec, ScreenSpec } from "../../_shared/types";
import deptConfig from "../../../../../screen-config/pd-meta/pd-bom-dept-authority.json";
import itemConfig from "../../../../../screen-config/pd-meta/pd-bom-item-authority.json";

export const metadata: Metadata = { title: "BOM 권한 조회" };

/**
 * BOM 권한 조회 — 4959(품목별부서권한) / 4960(부서별품목권한).
 * 세 분기가 `_SPDBOMDeptAuthorityQuery` 하나를 태그로 갈라 쓴다(D/I/G).
 * 봉투 스키마가 공통이라 입력 필드도 공통이며, 분기별로 무시되는 필드가 있을 뿐이다.
 *
 * ⚠ `ItemName`은 여기서만 nvarchar(200)다(다른 화면은 100).
 */
const FIELDS: FieldSpec[] = [
  { name: "deptName", label: "부서명", kind: "text", maxLength: 100 },
  { name: "deptSeq", label: "부서Seq", kind: "int" },
  { name: "itemName", label: "품목명", kind: "text", maxLength: 200 },
  { name: "itemNo", label: "품번", kind: "text", maxLength: 100 },
  { name: "spec", label: "규격", kind: "text", maxLength: 100 },
  { name: "itemClass", label: "품목분류", kind: "int" },
  { name: "assetSeq", label: "자산분류", kind: "int" },
  { name: "itemSeq", label: "품목Seq", kind: "int" },
];

const SPECS: Record<AuthorityMode, ScreenSpec> = {
  depts: {
    pgmSeq: 4960,
    title: "권한 등록 부서",
    endpoint: "/api/pd/bom/authority/depts",
    sp: "_SPDBOMDeptAuthorityQuery (tag D)",
    fields: FIELDS,
    columns: columnsFromConfig(deptConfig),
    notice: "품목Seq 외 조건은 SP가 무시합니다(원본 동작).",
  },
  items: {
    pgmSeq: 4959,
    title: "권한 등록 품목",
    endpoint: "/api/pd/bom/authority/items",
    sp: "_SPDBOMDeptAuthorityQuery (tag I)",
    fields: FIELDS,
    columns: columnsFromConfig(itemConfig),
    notice: "권한 테이블(_TPDBOMDeptAuthority)을 조인하므로 권한이 있는 품목만 나옵니다.",
  },
  candidates: {
    pgmSeq: 4959,
    title: "후보 품목 (권한 무관)",
    endpoint: "/api/pd/bom/authority/candidates",
    sp: "_SPDBOMDeptAuthorityQuery (tag G)",
    fields: FIELDS,
    columns: columnsFromConfig(itemConfig),
    notice:
      "권한 테이블을 타지 않는 전체 품목 후보입니다 — 「권한 목록」이 아닙니다. 부서Seq를 넣어도 무시됩니다.",
  },
};

export default function Page() {
  return <Client specs={SPECS} />;
}
