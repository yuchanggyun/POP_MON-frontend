import type { Metadata } from "next";
import QueryScreen from "../../_shared/QueryScreen";
import { columnsFromConfig } from "../../_shared/columns";
import type { ScreenSpec } from "../../_shared/types";
import config from "../../../../../screen-config/pd-meta/pd-base-proc-type.json";

export const metadata: Metadata = { title: "공정흐름유형등록 (조회)" };

/**
 * 공정흐름유형등록 (145 / FrmPDProcType) — 조회.
 *
 * 쓰기는 `PD_PROC_TYPE_WRITE_ENABLED` 태그 게이트(A/AD/ADU)로 통제되며 현재 전부 차단이다.
 * 특히 `U`는 `_TPDROUItemProcRev.ProcRevName`을 최대 3,435행 갱신하므로 사장 별도 결재 사항이다.
 * → 편집 UI는 두지 않는다.
 */
const SPEC: ScreenSpec = {
  pgmSeq: 145,
  title: "공정흐름유형등록 (조회)",
  endpoint: "/api/pd/proc-type/list",
  sp: "_SPDProcTypeQuery",
  fields: [
    {
      name: "procTypeName",
      label: "공정흐름유형명",
      kind: "text",
      maxLength: 50,
      placeholder: "부분 검색",
      width: "w-48",
    },
  ],
  columns: columnsFromConfig(config),
  notice: "조회 전용 화면입니다. 저장 경로는 태그 게이트로 차단돼 있습니다.",
};

export default function Page() {
  return <QueryScreen spec={SPEC} />;
}
