// app/(protected)/monit/fe/jegwan/_lib/constants.ts

import type { JegwanZoneDef } from "./types";

export const REFRESH_MS = 60_000;
/** 기준공수: 작업인원 × 8.5h (08:30~12:00 + 13:00~18:00) — monit/fe와 동일 */
export const STANDARD_WORK_HOURS = 8.5;

/**
 * 제관 라인 존 배치 (호기별 작업 상태 보드 도면 기준, 14컬럼 × 3행).
 * '제관 지그 작업'/'출하대기장소'는 구역 라벨(실적 카드 없음).
 * 쇼트/하도는 EVDM_TPDPOPBaseProcess에 공정 미등록 — 실적이 생기면 자동 표시된다.
 * 목록에 없는 존(자주검사/기타 제관)에 실적이 있으면 하단에 자동 섹션 추가.
 */
export const ZONES: JegwanZoneDef[] = [
  { name: "쇼트/하도", area: "1 / 1 / 2 / 3" },
  { name: "제관 지그 작업", area: "1 / 3 / 2 / 9", labelOnly: true },
  { name: "단품취부", area: "1 / 9 / 2 / 12" },
  { name: "서브작업", area: "1 / 12 / 2 / 15" },
  { name: "출하대기장소", area: "2 / 1 / 3 / 5", labelOnly: true },
  { name: "화염교정", area: "2 / 5 / 3 / 9" },
  { name: "가조립 레일용접", area: "2 / 9 / 3 / 15" },
  { name: "본용접", area: "3 / 1 / 4 / 5" },
  { name: "사상 및 수정작업", area: "3 / 5 / 4 / 9" },
  { name: "단품용접", area: "3 / 9 / 4 / 12" },
  { name: "파이프 절단", area: "3 / 12 / 4 / 15" },
];

export const KNOWN_ZONES = new Set(ZONES.map((z) => z.name));

/** WorkStatus 코드 → 카드 상태 색 (보드 범례와 동일한 시각 언어) */
export const STATUS_STYLES: Record<number, { label: string; bg: string; fg: string }> = {
  2000278001: { label: "작업중", bg: "#F5B301", fg: "#1A1A0A" },
  2000278004: { label: "작업완료", bg: "#67C23A", fg: "#0E2306" },
  2000278002: { label: "작업중단", bg: "#4FB3E8", fg: "#04202F" },
  2000278003: { label: "퇴근", bg: "#4FB3E8", fg: "#04202F" },
  2000278005: { label: "작업대기", bg: "#9AA5B5", fg: "#151A21" },
};

export const STATUS_FALLBACK = { label: "-", bg: "#9AA5B5", fg: "#151A21" };

export const LEGEND = [
  { label: "작업중", color: "#F5B301" },
  { label: "작업완료", color: "#67C23A" },
  { label: "중단/퇴근", color: "#4FB3E8" },
  { label: "대기/기타", color: "#9AA5B5" },
];
