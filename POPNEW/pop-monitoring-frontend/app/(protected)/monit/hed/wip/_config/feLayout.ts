// app/(protected)/monit/hed/wip/_config/feLayout.ts
// 이식 출처: app/(protected)/monit/fe/_lib/constants.ts (SECTIONS·IDLE_AREA·팔레트) @ 6e6672c (2026-07-06)
// 원본 SECTIONS는 공정명 문자열 키 → WIP의 ProcLocName과 불일치(스펙 §3)하므로 procLocSeq로 재정의.
// 색: 원본 Client.tsx:57-58이 인덱스 순환 적용 → 동일 규칙을 여기서 미리 전개한다.
import type { WipLayout, WipSlot } from "./types";

/** 원본 PROC_TINT_COLORS (13색) */
const TINTS = [
  "#E8F4F8", "#E3F2E8", "#E8EEF4", "#F0EDE8", "#E8E8F0", "#E3F4F4", "#F0F0E8",
  "#E8F4ED", "#F0E8EC", "#E4F4FF", "#E4FFF4", "#F4E8F0", "#F0F4E8",
];
/** 원본 PROC_ACCENT_COLORS (13색) */
const ACCENTS = [
  "#5B8C9F", "#6B9B7F", "#5B7C9F", "#9B8B6F", "#7B7B9F", "#5B9B9B", "#9B9B6F",
  "#6B9B8B", "#9B6B7B", "#4A7C9F", "#5B9B7F", "#9B6B8F", "#9B9B5B",
];
const IDLE_ACCENT = "#6B7280";
const IDLE_TINT = "#F3F4F6";

/** 원본 SECTIONS 순서 = 색 순환 인덱스 (비가동 제외 13개) */
const SECTIONS: Array<Pick<WipSlot, "key" | "title" | "procLocSeqs" | "gridArea">> = [
  { key: "subframe", title: "서브프레임그룹 조립", procLocSeqs: [3], gridArea: "1 / 1 / 4 / 3" },
  { key: "ladder-asm", title: "사다리조립", procLocSeqs: [13], gridArea: "1 / 3 / 2 / 5" },
  { key: "boom-asm", title: "굴절붐 조립", procLocSeqs: [31], gridArea: "1 / 5 / 2 / 7" },
  { key: "outrigger", title: "아웃트리거 조립 및 탑재", procLocSeqs: [2], gridArea: "1 / 7 / 2 / 10" },
  { key: "block", title: "통합블럭 조립 및 탑재", procLocSeqs: [4], gridArea: "1 / 10 / 2 / 13" },
  { key: "lower-elec", title: "하부 프레임 전기", procLocSeqs: [6], gridArea: "2 / 3 / 3 / 5" },
  { key: "turntable", title: "턴테이블 조립 및 탑재", procLocSeqs: [7], gridArea: "2 / 5 / 3 / 7" },
  { key: "chassis-mount", title: "샤시 마운팅", procLocSeqs: [10], gridArea: "2 / 7 / 3 / 10" },
  { key: "body-pre", title: "도장 전 바디", procLocSeqs: [14], gridArea: "2 / 10 / 3 / 13" },
  { key: "body-post", title: "도장 후 바디", procLocSeqs: [15], gridArea: "3 / 3 / 4 / 6" },
  { key: "elec-post", title: "도장 후 전기", procLocSeqs: [16], gridArea: "3 / 6 / 4 / 9" },
  { key: "turntable-post", title: "턴테이블 조립_도장 후", procLocSeqs: [8], gridArea: "3 / 9 / 4 / 11" },
  { key: "upper-elec", title: "상부탑재/전기작업", procLocSeqs: [11], gridArea: "3 / 11 / 4 / 13" },
];

export const FE_LAYOUT: WipLayout = {
  cols: 14,
  rows: 3,
  slots: [
    ...SECTIONS.map((s, i) => ({
      ...s,
      accent: ACCENTS[i % ACCENTS.length],
      tint: TINTS[i % TINTS.length],
    })),
    // 원본 IDLE_AREA. WIP 위치명은 'FE_비가동_검판_그외기타작업모음'(seq 25)
    { key: "idle", title: "비가동", procLocSeqs: [25], gridArea: "1 / 13 / 4 / 15", accent: IDLE_ACCENT, tint: IDLE_TINT },
  ],
};
