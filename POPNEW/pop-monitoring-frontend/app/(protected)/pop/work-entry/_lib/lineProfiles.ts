// app/(protected)/pop/work-entry/_lib/lineProfiles.ts
// 라인 전용 페이지 프로파일 — 스펙 docs/superpowers/specs/2026-09-05-pop-work-entry-line-pages-design.md §2
// 부서 목록은 여기 두지 않는다(백엔드 POP_LINE_PROFILES). 프론트는 `line` 키만 보낸다.

export type LineKey = "fe" | "cp-assy" | "cp-fab" | "rd" | "at";

export interface LineProfile {
  key: LineKey;
  /** 고정 생산사업장 (_TDAFactUnit.FactUnit) */
  factUnit: number;
  /** 잠금 배지 문구 (사업장명 · 라인명) */
  label: string;
  /** 타이틀 바·metadata.title */
  title: string;
  path: string;
}

export const LINE_ORDER: readonly LineKey[] = ["fe", "cp-assy", "cp-fab", "rd", "at"];

export const LINE_PROFILES: Record<LineKey, LineProfile> = {
  fe: { key: "fe", factUnit: 3, label: "특장 · FE", title: "POP 공정실적등록(N) · FE", path: "/pop/work-entry/fe" },
  "cp-assy": { key: "cp-assy", factUnit: 2, label: "CPT · CP 조립", title: "POP 공정실적등록(N) · CP 조립", path: "/pop/work-entry/cp-assy" },
  "cp-fab": { key: "cp-fab", factUnit: 2, label: "CPT · CP 제관", title: "POP 공정실적등록(N) · CP 제관", path: "/pop/work-entry/cp-fab" },
  rd: { key: "rd", factUnit: 6, label: "RD · RD 조립", title: "POP 공정실적등록(N) · RD 조립", path: "/pop/work-entry/rd" },
  at: { key: "at", factUnit: 4, label: "ATT · AT", title: "POP 공정실적등록(N) · AT", path: "/pop/work-entry/at" },
};
