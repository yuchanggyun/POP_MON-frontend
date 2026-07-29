import type { Metadata } from "next";
import QueryScreen from "../../_shared/QueryScreen";
import { columnsFromConfig } from "../../_shared/columns";
import type { ScreenSpec } from "../../_shared/types";
import config from "../../../../../screen-config/pd-meta/pd-base-process.json";

export const metadata: Metadata = { title: "공정명등록 (조회)" };

/**
 * 공정명등록 (3590 / FrmPDBaseProcess) — 조회.
 *
 * 쓰기(`POST /api/pd/base/process/save`)는 게이트가 닫혀 있고 NET-ZERO 미수행이라
 * **화면에 편집 UI를 두지 않는다.** 게이트만 열리면 실행 가능해지는 UI를 미리 만들지 않는다.
 * `IsDeletable`은 백엔드가 삭제가드 22테이블을 UNION 스캔해 계산한 값으로, 참고 표시만 한다.
 */
const SPEC: ScreenSpec = {
  pgmSeq: 3590,
  title: "공정명등록 (조회)",
  endpoint: "/api/pd/base/process/list",
  sp: "_SPDBaseProcessQuery",
  fields: [
    {
      name: "procName",
      label: "공정명",
      kind: "text",
      maxLength: 50,
      placeholder: "접두 검색",
    },
  ],
  columns: [
    ...columnsFromConfig(config),
    { key: "IsDeletable", caption: "삭제가능", align: "left" },
  ],
  notice:
    "조회 전용 화면입니다. 「삭제가능」은 참조 22테이블 검사 결과이며, 저장·삭제 경로는 차단돼 있습니다.",
};

export default function Page() {
  return <QueryScreen spec={SPEC} />;
}
