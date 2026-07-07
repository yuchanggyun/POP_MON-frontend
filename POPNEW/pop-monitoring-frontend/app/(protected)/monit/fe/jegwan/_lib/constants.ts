// app/(protected)/monit/fe/jegwan/_lib/constants.ts

import type { JegwanZoneDef } from "./types";

export const REFRESH_MS = 60_000;
/** 기준공수: 작업인원 × 8.5h (08:30~12:00 + 13:00~18:00) — monit/fe와 동일 */
export const STANDARD_WORK_HOURS = 8.5;

/**
 * 제관 라인 존 배치 (호기별 작업 상태 보드 도면 기준, 14컬럼 × 3행).
 * accent/tint = CP monitoringLayout 고정 팔레트 (GridCell ACCENT_TEXT 매핑과 호환).
 * '제관 지그 작업'/'출하대기장소'는 구역 라벨(실적 카드 없음).
 * 쇼트/하도는 EVDM_TPDPOPBaseProcess에 공정 미등록 — 실적이 생기면 자동 표시된다.
 * 목록에 없는 존(자주검사/기타 제관)에 실적이 있으면 하단에 자동 섹션 추가.
 */
export const ZONES: JegwanZoneDef[] = [
  { name: "쇼트/하도", area: "1 / 1 / 2 / 3", accent: "#6B7280", tint: "#F3F4F6" },
  { name: "제관 지그 작업", area: "1 / 3 / 2 / 9", labelOnly: true },
  { name: "단품취부", area: "1 / 9 / 2 / 12", accent: "#805AD5", tint: "#EEE9FA" },
  { name: "서브작업", area: "1 / 12 / 2 / 15", accent: "#059669", tint: "#D1FAE5" },
  { name: "출하대기장소", area: "2 / 1 / 3 / 5", labelOnly: true },
  { name: "화염교정", area: "2 / 5 / 3 / 9", accent: "#D97706", tint: "#FEF3C7" },
  { name: "가조립 레일용접", area: "2 / 9 / 3 / 15", accent: "#2B6CB0", tint: "#E7F0FA" },
  { name: "본용접", area: "3 / 1 / 4 / 5", accent: "#C53030", tint: "#FBE8E8" },
  { name: "사상 및 수정작업", area: "3 / 5 / 4 / 9", accent: "#3A7CA5", tint: "#E2F0F7" },
  { name: "단품용접", area: "3 / 9 / 4 / 12", accent: "#4C6FFF", tint: "#E8ECFB" },
  { name: "파이프 절단", area: "3 / 12 / 4 / 15", accent: "#2F855A", tint: "#E6F4EA" },
];

export const KNOWN_ZONES = new Set(ZONES.map((z) => z.name));

/** 자동 추가 존 기본 색 (기타 제관/자주검사) */
export const EXTRA_ZONE_ACCENT = "#6B7280";
export const EXTRA_ZONE_TINT = "#F3F4F6";

/**
 * WorkStatus 코드 → CP GridCell 상태 스타일 (셀 배경 + 뱃지).
 * CP 팔레트: emerald(작업 중)/teal(완료)/amber(대기 계열)/blue(재공 계열)/slate(기타)
 */
export type JegwanStatusStyle = {
  label: string;
  cellClassName: string;
  badgeClassName: string;
  dotClassName: string;
};

export const STATUS_STYLES: Record<number, JegwanStatusStyle> = {
  2000278001: {
    label: "작업 중",
    cellClassName: "bg-emerald-50 border-emerald-300/70",
    badgeClassName: "bg-emerald-100 text-emerald-700",
    dotClassName: "bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.6)]",
  },
  2000278004: {
    label: "완료",
    cellClassName: "bg-teal-50 border-teal-300/70",
    badgeClassName: "bg-teal-100 text-teal-700",
    dotClassName: "bg-teal-500",
  },
  2000278002: {
    label: "중단",
    cellClassName: "bg-amber-50 border-amber-300/70",
    badgeClassName: "bg-amber-100 text-amber-700",
    dotClassName: "bg-amber-500",
  },
  2000278003: {
    label: "퇴근",
    cellClassName: "bg-blue-50 border-blue-300/70",
    badgeClassName: "bg-blue-100 text-blue-700",
    dotClassName: "bg-blue-500",
  },
  2000278005: {
    label: "대기",
    cellClassName: "bg-slate-50 border-slate-300/70",
    badgeClassName: "bg-slate-100 text-slate-600",
    dotClassName: "bg-slate-400",
  },
};

export const STATUS_FALLBACK: JegwanStatusStyle = {
  label: "-",
  cellClassName: "bg-slate-50 border-slate-300/70",
  badgeClassName: "bg-slate-100 text-slate-600",
  dotClassName: "bg-slate-400",
};

/** 상단 범례 (TopBar LEGEND_ITEMS와 동일한 박스 스타일) */
export const LEGEND = [
  {
    label: "작업 중",
    boxClassName: "bg-emerald-50 border-emerald-200",
    dotClassName: "bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.5)]",
    textClassName: "text-emerald-700",
  },
  {
    label: "완료",
    boxClassName: "bg-teal-50 border-teal-200",
    dotClassName: "bg-teal-500",
    textClassName: "text-teal-700",
  },
  {
    label: "중단",
    boxClassName: "bg-amber-50 border-amber-200",
    dotClassName: "bg-amber-500",
    textClassName: "text-amber-700",
  },
  {
    label: "퇴근",
    boxClassName: "bg-blue-50 border-blue-200",
    dotClassName: "bg-blue-500",
    textClassName: "text-blue-700",
  },
  {
    label: "대기",
    boxClassName: "bg-slate-50 border-slate-200",
    dotClassName: "bg-slate-400",
    textClassName: "text-slate-600",
  },
];
