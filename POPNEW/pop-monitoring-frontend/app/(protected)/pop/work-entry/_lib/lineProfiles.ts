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
  /** 런처 카드의 라인코드 칩 (R3-Lines.dc.html) */
  code: string;
  /** 런처 카드의 라인명 — title 은 화면 제목이라 길다 (R3-Lines.dc.html) */
  shortName: string;
  path: string;
  /**
   * 백엔드 POP_LINE_PROFILES.zoneSource와 동일한 값(그대로 복제, 부서 번호처럼 민감하지
   * 않다 — factUnit과 같은 표시/분기용 상수). 'location' 경로(EVDM_TPDPOPLocation 직접
   * 조회)는 ShopCode=0·Shop=''로만 오므로 워크센터 필터가 무의미해진다(결함1) — 이 값으로
   * LineClient.tsx가 그 필터 UI를 숨긴다. 'terminal'로 복귀하면 이 값도 함께 되돌릴 것.
   */
  zoneSource: "terminal" | "location";
}

export const LINE_ORDER: readonly LineKey[] = ["fe", "cp-assy", "cp-fab", "rd", "at"];

export const LINE_PROFILES: Record<LineKey, LineProfile> = {
  fe: { key: "fe", factUnit: 3, label: "특장 · FE", title: "POP 공정실적등록(N) · FE", code: "FE", shortName: "FE", path: "/pop/work-entry/fe", zoneSource: "terminal" },
  "cp-assy": { key: "cp-assy", factUnit: 2, label: "CPT · CP 조립", title: "POP 공정실적등록(N) · CP 조립", code: "CPA", shortName: "CP 조립", path: "/pop/work-entry/cp-assy", zoneSource: "terminal" },
  "cp-fab": { key: "cp-fab", factUnit: 2, label: "CPT · CP 제관", title: "POP 공정실적등록(N) · CP 제관", code: "CPF", shortName: "CP 제관", path: "/pop/work-entry/cp-fab", zoneSource: "location" },
  rd: { key: "rd", factUnit: 6, label: "RD · RD 조립", title: "POP 공정실적등록(N) · RD 조립", code: "RD", shortName: "RD 조립", path: "/pop/work-entry/rd", zoneSource: "location" },
  at: { key: "at", factUnit: 4, label: "ATT · AT", title: "POP 공정실적등록(N) · AT", code: "AT", shortName: "AT", path: "/pop/work-entry/at", zoneSource: "terminal" },
};
